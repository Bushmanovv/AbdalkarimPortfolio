/**
 * The ORIZURU AD crane's geometry: the seven paths of the approved vector
 * master (public/brand/orizuru-crane.svg, viewBox 282 229 948 551), verbatim.
 * Used where the mark is drawn as line art (the About Me header), which needs
 * a stroke that stays crisp at small sizes. tests/engineering.test.ts checks
 * these against the SVG file, so the two can never drift apart.
 */
export const CRANE_VIEWBOX = "282 229 948 551";

export const CRANE_PATHS: readonly string[] = [
  "M316 320 L700 480 L580 602 Z",
  "M847 533 L1077 263 L954 617 Q950 592 929 579 Z",
  "M1082 265 L1196 348 L1065 316 Z",
  "M619 629 L715 629 L727 667 L586 667 Z",
  "M710 478 L466 746 L553 710 L689 546 Z",
  "M710 478 L778 689 L744 746 L689 546 Z",
  "M710 478 L928 586 C959 602 967 638 942 660 Q936 665 926 670 L744 746 L778 689 L869 649 C890 640 891 613 870 599 L739 515 Z",
];
