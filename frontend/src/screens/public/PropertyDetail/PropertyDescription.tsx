// import sanitizeHtml from "sanitize-html";
import type { Property } from "@/types/api";
import PropertyGallery from "./PropertyGallery";

// const SANITIZE_CONFIG = {
//   allowedTags: [
//     "p",
//     "b",
//     "i",
//     "u",
//     "strong",
//     "em",
//     "s",
//     "a",
//     "ul",
//     "ol",
//     "li",
//     "h1",
//     "h2",
//     "br",
//     "blockquote",
//   ],
//   allowedAttributes: { a: ["href"] },
//   disallowedTagsMode: "discard" as const,
// };

interface Props {
  property: Property;
}

export default function PropertyDescription({ property }: Props) {
  // const sanitized = property.description
  //   ? sanitizeHtml(property.description, SANITIZE_CONFIG)
  //   : "";

  return (
    <div className="w-full flex flex-col gap-8">
      <div className="w-full pb-8 border-b border-[#e8e6e3] flex flex-col gap-4">
        <h3 className="text-3xl md:text-4xl text-[#17191c]">
          Property Overview
        </h3>
        <p className="max-w-[700px] text-base lg:text-xl text-[#4c4c4c] font-normal">
          {property.name} offers a refined living experience with 4 spacious
          bedrooms and 3.5 elegant bathrooms across 3,150 sq ft. Built in 2018,
          this private detached home combines modern design with everyday
          functionality. Featuring a 2-car garage and premium finishes, it’s
          ideal for families seeking comfort, style, and convenience in one of
          Chicago’s desirable locations.
        </p>
        {/* {sanitized ? (
        <div
          className="max-w-[700px] leading-[1.8] text-[#4c4c4c] font-normal prose prose-sm whitespace-pre-line"
          dangerouslySetInnerHTML={{ __html: sanitized }}
        />
      ) : (
        <p className="max-w-[700px] leading-[1.8] text-[#4c4c4c] font-normal">
          No description provided.
        </p>
      )} */}
      </div>
      <div className="w-full pb-8 border-b border-[#e8e6e3] flex flex-col gap-4">
        <h3 className="text-3xl md:text-4xl text-[#17191c]">
          Architectural Vision
        </h3>
        <p className="max-w-[700px] text-base lg:text-xl text-[#4c4c4c] font-normal">
          Designed with a modern architectural approach, Riverbend Villas
          reflects clean lines, open spaces, and natural light integration. The
          layout emphasizes both privacy and connectivity, creating a seamless
          flow between living areas. Every detail—from structure to
          finishing—focuses on balance, functionality, and timeless design that
          enhances everyday living.
        </p>
    
      </div>
    </div>
  );
}
