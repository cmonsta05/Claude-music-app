/* eslint-disable @next/next/no-img-element */

/** Round image, or the first letter on a gradient when there's no picture. */
export default function Avatar({ name, src, size }: { name: string; src: string | null; size?: number }) {
  return (
    <div className="avatar" style={size ? { width: size, height: size, fontSize: size * 0.4 } : undefined}>
      {src ? <img src={src} alt="" loading="lazy" /> : name.slice(0, 1).toUpperCase()}
    </div>
  );
}
