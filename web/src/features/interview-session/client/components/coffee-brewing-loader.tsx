import Image from "next/image";

interface CoffeeBrewingLoaderProps {
  label: string;
}

/**
 * AIの返事を待つ間に出す、キャラクターがコーヒーを淹れている動く絵
 * （動きは SVG ファイル内の CSS アニメーション。動きを減らす設定では止まる）
 */
export function CoffeeBrewingLoader({ label }: CoffeeBrewingLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center gap-2 py-2"
    >
      <Image
        src="/illustrations/brewing-coffee.svg"
        alt=""
        width={240}
        height={180}
        unoptimized
        priority
      />
      <p className="text-lg font-bold text-qa-ink-muted">{label}</p>
    </div>
  );
}
