import Image from "next/image";
import { Avatar, Style } from "@dicebear/core";
import definition from "@dicebear/styles/adventurer.json";

const style = new Style(definition);

export function AvatarPicker({
  seed,
  onShuffle,
  disabled,
}: {
  seed: string;
  onShuffle: () => void;
  disabled: boolean;
}) {
  const src = new Avatar(style, { seed, size: 128 }).toDataUri();

  return (
    <div className="flex items-center gap-4">
      <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-highlight">
        <Image
          src={src}
          alt="Your selected avatar"
          width={80}
          height={80}
          unoptimized
        />
      </div>
      <button
        type="button"
        onClick={onShuffle}
        disabled={disabled}
        className="min-h-11 rounded-control border border-control-border px-4 py-2 font-bold hover:bg-surface-elevated">
        Try another avatar
      </button>
    </div>
  );
}
