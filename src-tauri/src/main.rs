// 发布版不弹出控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager};
use tauri_plugin_window_state::StateFlags;

const LIBRARY_FILE: &str = "library.json";
const BACKUP_FILE: &str = "library.backup.json";
const IMAGES_DIR: &str = "images";
const EMPTY_LIBRARY: &str = "{\"version\":1,\"games\":[]}";
/// 单张图片的大小上限（前端已压缩过，正常远小于这个值）
const MAX_IMAGE_BYTES: usize = 64 * 1024 * 1024;

type CmdResult<T> = Result<T, String>;

/// 数据目录：%APPDATA%\<identifier>，同时确保 images 子目录存在
fn data_dir(app: &AppHandle) -> CmdResult<PathBuf> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法定位数据目录：{e}"))?;
    fs::create_dir_all(dir.join(IMAGES_DIR)).map_err(|e| format!("无法创建数据目录：{e}"))?;
    Ok(dir)
}

/// 读取文件，且只有内容是合法 JSON 时才返回
fn read_json(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str::<serde_json::Value>(&text).ok()?;
    Some(text)
}

/// 先写临时文件再改名，避免写到一半断电导致文件损坏
fn write_atomic(path: &Path, bytes: &[u8], durable: bool) -> std::io::Result<()> {
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        if durable {
            file.sync_all()?;
        }
    }
    fs::rename(&tmp, path)
}

/// 图片文件名只允许「字母数字_-」加一个图片扩展名，杜绝路径穿越
fn is_safe_image_name(name: &str) -> bool {
    let Some((stem, ext)) = name.rsplit_once('.') else {
        return false;
    };
    !stem.is_empty()
        && stem.len() <= 96
        && stem
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        && matches!(ext, "webp" | "jpg" | "png")
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Paths {
    data_dir: String,
    images_dir: String,
}

#[tauri::command]
fn get_paths(app: AppHandle) -> CmdResult<Paths> {
    let dir = data_dir(&app)?;
    Ok(Paths {
        data_dir: dir.to_string_lossy().into_owned(),
        images_dir: dir.join(IMAGES_DIR).to_string_lossy().into_owned(),
    })
}

#[tauri::command]
fn load_library(app: AppHandle) -> CmdResult<String> {
    let dir = data_dir(&app)?;
    let main = dir.join(LIBRARY_FILE);
    if let Some(text) = read_json(&main) {
        return Ok(text);
    }
    if let Some(text) = read_json(&dir.join(BACKUP_FILE)) {
        return Ok(text);
    }
    if main.exists() {
        // 文件在但读不出来：报错而不是当成空库，防止下一次保存把数据覆盖掉
        return Err(format!(
            "资料库文件无法读取，也没有可用的备份：{}",
            main.display()
        ));
    }
    Ok(EMPTY_LIBRARY.to_string())
}

#[tauri::command]
fn save_library(app: AppHandle, data: String) -> CmdResult<()> {
    serde_json::from_str::<serde_json::Value>(&data).map_err(|e| format!("资料库数据无效：{e}"))?;
    let dir = data_dir(&app)?;
    let main = dir.join(LIBRARY_FILE);
    // 覆盖前把上一份完好的资料库留作备份
    if read_json(&main).is_some() {
        let _ = fs::copy(&main, dir.join(BACKUP_FILE));
    }
    write_atomic(&main, data.as_bytes(), true).map_err(|e| format!("保存资料库失败：{e}"))
}

/// 前端以原始二进制发送图片内容，文件名放在 x-file-name 请求头里
#[tauri::command]
fn save_image(app: AppHandle, request: Request<'_>) -> CmdResult<()> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("图片数据格式不正确".into());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|value| value.to_str().ok())
        .ok_or("缺少图片文件名")?;
    if !is_safe_image_name(name) {
        return Err(format!("非法的图片文件名：{name}"));
    }
    if bytes.is_empty() || bytes.len() > MAX_IMAGE_BYTES {
        return Err("图片大小超出限制".into());
    }
    let path = data_dir(&app)?.join(IMAGES_DIR).join(name);
    write_atomic(&path, bytes, false).map_err(|e| format!("保存图片失败：{e}"))
}

#[tauri::command]
fn delete_images(app: AppHandle, names: Vec<String>) -> CmdResult<()> {
    let dir = data_dir(&app)?.join(IMAGES_DIR);
    for name in names.iter().filter(|name| is_safe_image_name(name)) {
        match fs::remove_file(dir.join(name)) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(format!("删除图片失败：{e}")),
        }
    }
    Ok(())
}

#[tauri::command]
fn open_data_dir(app: AppHandle) -> CmdResult<()> {
    let dir = data_dir(&app)?;
    #[cfg(target_os = "windows")]
    let opener = "explorer";
    #[cfg(target_os = "macos")]
    let opener = "open";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let opener = "xdg-open";
    std::process::Command::new(opener)
        .arg(&dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("无法打开文件夹：{e}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(
            // 记住窗口大小、位置和最大化状态
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        // 窗口先隐藏，页面加载完再显示，避免启动时白屏闪烁
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), PageLoadEvent::Finished) {
                let _ = webview.window().show();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_paths,
            load_library,
            save_library,
            save_image,
            delete_images,
            open_data_dir
        ])
        .run(tauri::generate_context!())
        .expect("启动游迹失败");
}

#[cfg(test)]
mod tests {
    use super::is_safe_image_name;

    #[test]
    fn image_names_are_validated() {
        assert!(is_safe_image_name("a1B2_c-3.webp"));
        assert!(is_safe_image_name("cover_t.jpg"));
        assert!(!is_safe_image_name("../evil.webp"));
        assert!(!is_safe_image_name("dir\\evil.webp"));
        assert!(!is_safe_image_name("noext"));
        assert!(!is_safe_image_name(".webp"));
        assert!(!is_safe_image_name("a.exe"));
        assert!(!is_safe_image_name("a.b.webp"));
    }
}
