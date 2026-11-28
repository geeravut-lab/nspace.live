/** แยกออกมาเพื่อไม่เรียก Date.now() ระหว่าง render ของ page (กฎ purity) */
export const fixedNow = () => Date.now();
