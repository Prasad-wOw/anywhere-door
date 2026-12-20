"use client";

import { useEffect, useState } from "react";

export interface ViewportDimensions {
  width: number;
  height: number;
  isMobile: boolean;
  isTablet: boolean;
}

export function useViewport(): ViewportDimensions {
  const [dims, setDims] = useState<ViewportDimensions>(() => {
    if (typeof window === "undefined") {
      return { width: 1440, height: 900, isMobile: false, isTablet: false };
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      width: w,
      height: h,
      isMobile: w < 640,
      isTablet: w >= 640 && w < 1024,
    };
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const update = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setDims({
        width: w,
        height: h,
        isMobile: w < 640,
        isTablet: w >= 640 && w < 1024,
      });
    };

    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(update, 140);
    };

    update();
    window.addEventListener("resize", onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return dims;
}
