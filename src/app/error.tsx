"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto grid min-h-[60dvh] max-w-lg place-items-center px-4 text-center">
      <div>
        <h1 className="font-display text-3xl font-semibold">เกิดข้อผิดพลาด · Something went wrong</h1>
        <button onClick={reset} className="btn btn-primary mt-6">ลองใหม่ · Try again</button>
      </div>
    </div>
  );
}
