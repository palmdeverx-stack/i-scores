import type { TextTransformValue } from '../extension/text-transform';

import { editorClasses } from '../classes';
import { ToolbarItem } from './toolbar-item';
import { toolbarIcons } from './toolbar-icons';

const marks = [
  { value: 'bold', label: 'Bold' },
  { value: 'italic', label: 'Italic' },
  { value: 'underline', label: 'Underline' },
  { value: 'strike', label: 'Strike' },
] as const;

const transforms = [
  { value: 'uppercase', label: 'Uppercase' },
  { value: 'lowercase', label: 'Lowercase' },
  { value: 'capitalize', label: 'Capitalize' },
] as const;

export type BubbleTextMark = (typeof marks)[number]['value'];

export function BubbleMarkButtons({
  isActive,
  onToggle,
}: {
  isActive: (mark: BubbleTextMark) => boolean;
  onToggle: (mark: BubbleTextMark) => void;
}) {
  return marks.map(({ value, label }) => (
    <ToolbarItem
      key={value}
      aria-label={label}
      aria-pressed={isActive(value)}
      active={isActive(value)}
      className={editorClasses.toolbar[value]}
      onClick={() => onToggle(value)}
      icon={toolbarIcons[value]}
    />
  ));
}

export function BubbleTransformButtons({
  isActive,
  onToggle,
}: {
  isActive: (value: TextTransformValue) => boolean;
  onToggle: (value: TextTransformValue) => void;
}) {
  return transforms.map(({ value, label }) => (
    <ToolbarItem
      key={value}
      aria-label={label}
      aria-pressed={isActive(value)}
      active={isActive(value)}
      className={editorClasses.toolbar.clear}
      onClick={() => onToggle(value)}
      icon={toolbarIcons[value]}
    />
  ));
}

export function BubbleClearButton({ onClear }: { onClear: () => void }) {
  return (
    <ToolbarItem
      aria-label="Clear format"
      className={editorClasses.toolbar.clear}
      onClick={onClear}
      icon={toolbarIcons.clear}
    />
  );
}
