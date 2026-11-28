"use client";

import dynamic from "next/dynamic";

const Loading = () => <div className="grid h-full min-h-72 w-full place-items-center rounded-2xl bg-surface-2"><span className="ns-spinner size-7 text-primary" aria-hidden /></div>;

export const MapViewLazy = dynamic(() => import("./MapView").then((m) => m.MapView), { ssr: false, loading: Loading });
export const MapPickerLazy = dynamic(() => import("./MapView").then((m) => m.MapPicker), { ssr: false, loading: Loading });
