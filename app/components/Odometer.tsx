"use client";

import { useEffect, useState } from "react";

export default function Odometer({ className = "" }: { className?: string }) {
  const [count, setCount] = useState(8_412_553_201);

  useEffect(() => {
    const id = setInterval(() => {
      setCount((c) => c + 700 + Math.floor(Math.random() * 900));
    }, 72);
    return () => clearInterval(id);
  }, []);

  return (
    <span className={`tnum font-mono ${className}`}>
      {count.toLocaleString("en-US")}
    </span>
  );
}
