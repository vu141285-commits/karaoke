export const APP_ICON_URL = "/assets/aistudio/Gemini_Generated_Image_4934d1e0273a8194_2952b45d.png";

export function YMusicLogo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src={APP_ICON_URL}
      width={size}
      height={size}
      alt="YMusic Web"
      className={`rounded-lg object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
