import type { RefObject } from "react";

interface WordmarkCatSpriteProps {
  rootRef: RefObject<HTMLDivElement | null>;
}

/** Articulated side-profile and front-facing seated SVG rig for the wordmark NPC cat. */
export function WordmarkCatSprite({ rootRef }: WordmarkCatSpriteProps) {
  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-20 h-[42px] w-[56px] will-change-transform"
      style={{ transform: "translate3d(120px, 80px, 0)" }}
    >
      {/* Startle indicator (`!`) shown only when reacting to mouse movement */}
      <span
        data-cat-part="badge"
        style={{ opacity: 0 }}
        className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-[2px] bg-[#121314] px-1 py-px font-mono text-[8px] leading-none font-bold tracking-wider whitespace-nowrap text-[#facc15] transition-opacity duration-150"
      >
        !
      </span>

      <svg
        viewBox="0 0 56 42"
        width="56"
        height="42"
        className="overflow-visible drop-shadow-[0_2px_0_rgba(107,33,168,0.28)]"
      >
        <g data-cat-part="bodyGroup">
          {/* Ground / Perch dynamic contact shadow */}
          <ellipse
            data-cat-part="shadow"
            cx="27"
            cy="38.2"
            rx="13"
            ry="1.9"
            fill="rgba(18, 19, 20, 0.24)"
          />

          {/* Side-Profile Articulated Cat Rig */}
          <g data-cat-part="sideProfileGroup">
            {/* Far-side Limbs (Back-Left & Front-Right, behind torso) */}
            <path
              data-cat-part="legBL"
              d="M 16.8 26.7 Q 14.5 32 16.2 37.2"
              fill="none"
              stroke="#2c1e38"
              strokeWidth="3.3"
              strokeLinecap="round"
            />
            <path
              data-cat-part="legFR"
              d="M 34.1 26.7 Q 36.2 32 34.7 37.2"
              fill="none"
              stroke="#2c1e38"
              strokeWidth="3.3"
              strokeLinecap="round"
            />

            {/* Articulated Cubic-Bezier Tail */}
            <path
              data-cat-part="tail"
              d="M 15.4 22.3 C 10 18, 9 11, 13 8"
              fill="none"
              stroke="#121314"
              strokeWidth="3.4"
              strokeLinecap="round"
            />

            {/* Deformable Spine & Belly Feline Torso Spline */}
            <path
              data-cat-part="torso"
              d="M 14.8 20.1 Q 26.8 20.1 38.7 20.1 Q 39.9 25.0 37.3 29.3 Q 26.8 29.3 16.2 29.3 Q 12.8 24.9 14.8 20.1 Z"
              fill="#121314"
              stroke="#d591fe"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* Collar / Blueprint Cyber Tag */}
            <path
              data-cat-part="collar"
              d="M 35 20.9 L 38.3 27.3"
              stroke="#a855f7"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle
              data-cat-part="bell"
              cx="38.3"
              cy="28.3"
              r="1.55"
              fill="#facc15"
            />

            {/* Near-side Limbs (Back-Right & Front-Left, in front of torso) */}
            <path
              data-cat-part="legBR"
              d="M 19 26.7 Q 16.5 32 18.4 37.2"
              fill="none"
              stroke="#121314"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              data-cat-part="legFL"
              d="M 36.3 26.7 Q 38.5 32 37 37.2"
              fill="none"
              stroke="#121314"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Tucked Loaf Paws (shown when sleeping or loafing) */}
            <g data-cat-part="loafPaws" opacity="0">
              <ellipse
                cx="20.5"
                cy="33.2"
                rx="3.6"
                ry="1.8"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="0.9"
              />
              <ellipse
                cx="35.5"
                cy="33.2"
                rx="3.6"
                ry="1.8"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="0.9"
              />
            </g>

            {/* Articulated Head & Ears Group */}
            <g data-cat-part="headGroup">
              <polygon
                data-cat-part="earL"
                points="32,12.5 33.2,5.2 37.8,11"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              <polygon
                points="33.2,11.3 33.9,7.1 36.6,10.7"
                fill="#c084fc"
              />
              <polygon
                data-cat-part="earR"
                points="38.2,11 42.5,5.2 43.8,13"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              <polygon
                points="39.3,10.7 41.8,7.2 42.6,11.7"
                fill="#c084fc"
              />

              <rect
                x="31"
                y="10"
                width="14.2"
                height="11.6"
                rx="5.4"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="1.2"
              />

              <g data-cat-part="eyes">
                <ellipse
                  cx="37.5"
                  cy="15.3"
                  rx="1.45"
                  ry="1.65"
                  fill="#facc15"
                />
                <ellipse
                  cx="37.9"
                  cy="15.3"
                  rx="0.55"
                  ry="1.25"
                  fill="#121314"
                />
                <ellipse
                  cx="42.2"
                  cy="15.3"
                  rx="1.45"
                  ry="1.65"
                  fill="#facc15"
                />
                <ellipse
                  cx="42.6"
                  cy="15.3"
                  rx="0.55"
                  ry="1.25"
                  fill="#121314"
                />
              </g>

              <polygon points="40.2,17.3 41.6,17.3 40.9,18.3" fill="#f472b6" />
              <path
                data-cat-part="tongue"
                d="M 40.3 19.1 Q 42.8 21.4 43.6 21.2 Q 42.1 19.6 41.3 18.8 Z"
                fill="#fb7185"
                opacity="0"
              />
              <line
                x1="31.5"
                y1="17.3"
                x2="28"
                y2="16.5"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <line
                x1="31.5"
                y1="18.7"
                x2="28.2"
                y2="19.3"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <line
                x1="44.5"
                y1="17.3"
                x2="47.8"
                y2="16.5"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <line
                x1="44.5"
                y1="18.7"
                x2="47.6"
                y2="19.3"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
            </g>
          </g>

          {/* Front-Facing Seated Cat Pose Group (looking directly at user) */}
          <g data-cat-part="frontSitGroup" style={{ display: "none" }}>
            <path
              data-cat-part="frontTail"
              d="M 34.5 34.8 C 39.2 36.4, 42.8 35.8, 43.5 32.8"
              fill="none"
              stroke="#121314"
              strokeWidth="3.3"
              strokeLinecap="round"
            />
            <path
              data-cat-part="frontBody"
              d="M 22.2 19.6 Q 28 18.2 33.8 19.6 C 37.5 23.5, 37.6 29.8, 36.2 35.8 Q 28 37.2 19.8 35.8 C 18.4 29.8, 18.5 23.5, 22.2 19.6 Z"
              fill="#121314"
              stroke="#d591fe"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M 24.4 25.5 L 24.6 35.6 M 31.6 25.5 L 31.4 35.6"
              stroke="#2c1e38"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <ellipse
              cx="24.5"
              cy="36.6"
              rx="2.7"
              ry="1.45"
              fill="#121314"
              stroke="#d591fe"
              strokeWidth="0.95"
            />
            <ellipse
              cx="31.5"
              cy="36.6"
              rx="2.7"
              ry="1.45"
              fill="#121314"
              stroke="#d591fe"
              strokeWidth="0.95"
            />
            <path
              d="M 22.3 20.6 Q 28 22.6 33.7 20.6"
              fill="none"
              stroke="#a855f7"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="28" cy="22.8" r="1.65" fill="#facc15" />

            <g data-cat-part="frontHeadGroup">
              <polygon
                points="19.8,13.5 18.4,5.2 25.0,10.2"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              <polygon
                points="20.7,12.2 19.8,7.2 24.0,10.5"
                fill="#c084fc"
              />
              <polygon
                points="36.2,13.5 37.6,5.2 31.0,10.2"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              <polygon
                points="35.3,12.2 36.2,7.2 32.0,10.5"
                fill="#c084fc"
              />
              <rect
                x="19.6"
                y="9.2"
                width="16.8"
                height="12.0"
                rx="5.8"
                fill="#121314"
                stroke="#d591fe"
                strokeWidth="1.2"
              />
              <g data-cat-part="frontEyes">
                <ellipse
                  cx="24.6"
                  cy="14.6"
                  rx="1.55"
                  ry="1.75"
                  fill="#facc15"
                />
                <ellipse
                  cx="24.6"
                  cy="14.6"
                  rx="0.6"
                  ry="1.3"
                  fill="#121314"
                />
                <ellipse
                  cx="31.4"
                  cy="14.6"
                  rx="1.55"
                  ry="1.75"
                  fill="#facc15"
                />
                <ellipse
                  cx="31.4"
                  cy="14.6"
                  rx="0.6"
                  ry="1.3"
                  fill="#121314"
                />
              </g>
              <polygon points="27.2,16.7 28.8,16.7 28.0,17.7" fill="#f472b6" />
              <path
                d="M 26.3 18.4 Q 27.2 19.2 28 18.2 Q 28.8 19.2 29.7 18.4"
                fill="none"
                stroke="#d591fe"
                strokeWidth="0.85"
                strokeLinecap="round"
              />
              <line
                x1="20.2"
                y1="16.4"
                x2="15.8"
                y2="15.5"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <line
                x1="20.2"
                y1="17.9"
                x2="16.0"
                y2="18.6"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <line
                x1="35.8"
                y1="16.4"
                x2="40.2"
                y2="15.5"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <line
                x1="35.8"
                y1="17.9"
                x2="40.0"
                y2="18.6"
                stroke="#121314"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
