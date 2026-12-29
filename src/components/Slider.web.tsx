import type { SliderProps } from './Slider';

/** The browser's own slider, so it works with a thumb, a mouse, the arrow keys and a screen reader. Its looks are in public/index.html. */
export function Slider({ value, steps, onChange, label, text }: SliderProps) {
  const at = value ?? Math.floor((steps - 1) / 2);
  return (
    <input
      type="range"
      className="tc-range"
      min={0}
      max={steps - 1}
      step={1}
      value={at}
      aria-label={label}
      aria-valuetext={text}
      data-empty={value == null ? '' : undefined}
      // Setting it where it already stands counts too, when nothing was chosen yet.
      onPointerUp={(e) => value == null && onChange(Number(e.currentTarget.value))}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ ['--at' as string]: `${(at / Math.max(1, steps - 1)) * 100}%` }}
    />
  );
}
