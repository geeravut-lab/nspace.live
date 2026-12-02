"use client";
export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="btn btn-primary min-h-11" onClick={() => window.print()} data-testid="print-now">{label}</button>;
}
