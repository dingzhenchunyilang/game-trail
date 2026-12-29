import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Density, SortKey } from '../lib/types';
import {
  IconCheck,
  IconChevronDown,
  IconClose,
  IconGridLarge,
  IconGridMedium,
  IconGridSmall,
  IconPlus,
  IconSearch,
  IconSort,
} from './icons';

export const SORT_LABELS: Record<SortKey, string> = {
  recent: '最近添加',
  rating: '评分最高',
  name: '按名称',
};

const DENSITIES: { key: Density; label: string; Icon: typeof IconGridSmall }[] = [
  { key: 'compact', label: '小卡片', Icon: IconGridSmall },
  { key: 'cozy', label: '中卡片', Icon: IconGridMedium },
  { key: 'large', label: '大卡片', Icon: IconGridLarge },
];

interface ToolbarProps {
  total: number;
  shown: number;
  average: number | null;
  query: string;
  onQuery: (query: string) => void;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  density: Density;
  onDensity: (density: Density) => void;
  onAdd: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
  scrolled: boolean;
}

export function Toolbar(props: ToolbarProps) {
  const { total, shown, average, query, onQuery, sort, onSort, density, onDensity, onAdd, searchRef, scrolled } = props;
  const filtering = query.trim().length > 0;

  return (
    <div className={`toolbar${scrolled ? ' is-scrolled' : ''}`}>
      <div className="toolbar-title">
        <h1>游戏库</h1>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={total === 0 ? 'empty' : filtering ? 'filter' : 'total'}
            className="toolbar-subtitle"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {total === 0 ? (
              '开始记录你玩过的游戏'
            ) : filtering ? (
              <>
                找到 <b>{shown}</b> 款
              </>
            ) : (
              <>
                已记录 <b>{total}</b> 款
                {average !== null && (
                  <>
                    <span className="dot" />
                    平均 <b>{average.toFixed(1)}</b> 星
                  </>
                )}
              </>
            )}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="toolbar-actions">
        {total > 0 && (
          <>
            <label className={`search${query ? ' has-value' : ''}`}>
              <IconSearch size={16} />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    if (query) onQuery('');
                    else e.currentTarget.blur();
                  }
                }}
                placeholder="搜索名称或评价"
                spellCheck={false}
              />
              <AnimatePresence>
                {query ? (
                  <motion.button
                    className="search-clear"
                    onClick={() => {
                      onQuery('');
                      searchRef.current?.focus();
                    }}
                    aria-label="清空搜索"
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={{ duration: 0.14 }}
                  >
                    <IconClose size={12} />
                  </motion.button>
                ) : (
                  <motion.kbd
                    className="search-kbd"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                  >
                    Ctrl F
                  </motion.kbd>
                )}
              </AnimatePresence>
            </label>

            <SortMenu value={sort} onChange={onSort} />

            <div className="segmented" role="radiogroup" aria-label="卡片大小">
              {DENSITIES.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  role="radio"
                  aria-checked={density === key}
                  className={`segmented-item${density === key ? ' is-active' : ''}`}
                  onClick={() => onDensity(key)}
                  title={label}
                  aria-label={label}
                >
                  {density === key && (
                    <motion.span
                      layoutId="density-pill"
                      className="segmented-pill"
                      transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                    />
                  )}
                  <Icon size={15} />
                </button>
              ))}
            </div>
          </>
        )}

        <motion.button
          className="btn btn-primary"
          onClick={onAdd}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          title="添加游戏（Ctrl+N）"
        >
          <IconPlus size={16} strokeWidth={2.4} />
          添加游戏
        </motion.button>
      </div>
    </div>
  );
}

function SortMenu({ value, onChange }: { value: SortKey; onChange: (sort: SortKey) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className="dropdown" ref={rootRef}>
      <button
        className={`btn btn-ghost dropdown-trigger${open ? ' is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <IconSort size={15} />
        {SORT_LABELS[value]}
        <IconChevronDown size={14} className="dropdown-caret" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            className="menu dropdown-menu"
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <li key={key}>
                <button
                  role="option"
                  aria-selected={value === key}
                  className={`menu-item${value === key ? ' is-selected' : ''}`}
                  onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                >
                  <span>{SORT_LABELS[key]}</span>
                  {value === key && <IconCheck size={15} />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
