import { useState } from "react";
import { MapPin } from "lucide-react";
import LazyImage from "@/components/common/LazyImage";
import PropertyGalleryLightbox from "./PropertyGalleryLightbox";

interface Props {
  images: string[];
  name: string;
}

const GALLERY_HEIGHT = 520;
const GAP = 16; // matches Tailwind's gap-4

export default function PropertyGallery({ images, name }: Props) {
  const [active, setActive] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (!images.length) {
    return (
      <div
        style={{ height: GALLERY_HEIGHT }}
        className="w-full flex items-center justify-center bg-brand-mist"
      >
        <MapPin size={32} className="text-[#a3a6af]" />
      </div>
    );
  }

  const count = images.length;
  const rightSideImages = images.slice(1, 3);

  // right column height per tile so the stack's total height
  // (including gaps) always equals GALLERY_HEIGHT exactly
  const rightTileHeight =
    rightSideImages.length > 0
      ? (GALLERY_HEIGHT - GAP * (rightSideImages.length - 1)) /
        rightSideImages.length
      : 0;

  return (
    <>
      {/* desktop */}
      <div className="w-full hidden lg:block">
        {count === 1 && (
          <button
            onClick={() => setLightboxIndex(0)}
            style={{ height: GALLERY_HEIGHT }}
            className="w-full overflow-hidden block outline outline-1 -outline-offset-1 outline-black/10"
          >
            <LazyImage src={images[0]} alt={name} />
          </button>
        )}

        {count >= 2 && (
          <div className="w-full grid grid-cols-2 gap-4">
            <button
              onClick={() => setLightboxIndex(0)}
              style={{ height: GALLERY_HEIGHT }}
              className="w-full overflow-hidden block outline outline-1 -outline-offset-1 outline-black/10"
            >
              <LazyImage src={images[0]} alt={name} />
            </button>

            <div className="flex flex-col gap-4">
              {rightSideImages.map((src, i) => (
                <button
                  key={i}
                  onClick={() => setLightboxIndex(i + 1)}
                  style={{ height: rightTileHeight }}
                  className="relative w-full overflow-hidden block outline outline-1 -outline-offset-1 outline-black/10"
                >
                  <LazyImage src={src} alt={`${name} ${i + 2}`} />
                  {i === 1 && count > 3 && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-base lg:text-base">
                      +{count - 3} more
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* mobile */}
      <div className="flex flex-col gap-2 lg:hidden">
        <button
          onClick={() => setLightboxIndex(active)}
          className="w-full h-[300px] overflow-hidden block outline outline-1 -outline-offset-1 outline-black/10"
        >
          <LazyImage src={images[active]} alt={name} />
        </button>
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {images.map((src, i) => (
              <button
                key={i}
                onClick={() => setActive(i)}
                className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors ${
                  active === i ? "border-[#17191c]" : "border-transparent"
                }`}
              >
                <LazyImage src={src} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>

      {lightboxIndex !== null && (
        <PropertyGalleryLightbox
          images={images}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onIndexChange={setLightboxIndex}
        />
      )}
    </>
  );
}