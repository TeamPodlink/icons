import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  fetchOutlineSvgTemplate,
  instantiateOutlineSvg,
} from "@/lib/outline-mode";

/**
 * Renders an exported icon SVG in Adobe Illustrator–style Outline Mode:
 * crisp non-scaling hairline strokes with all fills, gradients, blurs,
 * shadows, and clipping masks stripped and mask/clip paths revealed.
 */
export function OutlineSvg({
  src,
  alt,
  className,
  strokeWidth = 1,
  lazy = false,
  overflowVisible = false,
}: {
  src: string;
  alt: string;
  className?: string;
  strokeWidth?: number;
  lazy?: boolean;
  overflowVisible?: boolean;
}) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const rawId = useId();
  const prefix = useMemo(() => `ol_${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}_`, [rawId]);
  const [visible, setVisible] = useState(!lazy);
  const [template, setTemplate] = useState<string | null>(null);

  useEffect(() => {
    if (!lazy || visible) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [lazy, visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    fetchOutlineSvgTemplate(src)
      .then((tpl) => {
        if (!cancelled) setTemplate(tpl);
      })
      .catch(() => {
        if (!cancelled) setTemplate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [src, visible]);

  const html = useMemo(
    () => (template ? instantiateOutlineSvg(template, prefix) : null),
    [template, prefix]
  );

  return (
    <span
      ref={hostRef}
      role="img"
      aria-label={alt}
      style={{ strokeWidth: `${strokeWidth}px` }}
      className={cn(
        "block text-neutral-900 dark:text-neutral-100",
        overflowVisible ? "[&>svg]:overflow-visible" : "[&>svg]:overflow-hidden",
        className
      )}
      dangerouslySetInnerHTML={html ? { __html: html } : undefined}
    />
  );
}
