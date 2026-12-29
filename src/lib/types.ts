export interface ImageRef {
  /** 原图文件名（位于数据目录的 images 下） */
  file: string;
  /** 缩略图文件名 */
  thumb: string;
  width: number;
  height: number;
  /** 主色调，#rrggbb */
  color: string;
}

export interface Game {
  id: string;
  name: string;
  /** 0–10，1 分代表半颗星，0 表示未评分 */
  rating: number;
  review: string;
  cover: ImageRef | null;
  screenshots: ImageRef[];
  createdAt: number;
  updatedAt: number;
}

export type SortKey = 'recent' | 'rating' | 'name';
export type Density = 'compact' | 'cozy' | 'large';
