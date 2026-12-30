import { Anton, Bagel_Fat_One, Caveat_Brush, Orbitron, Pirata_One, Playfair_Display, Rye, Special_Elite } from "next/font/google";

// Not preloaded: a browser only downloads the ones a game on the page actually uses.
const classic = Playfair_Display({ subsets: ["latin"], weight: "800", variable: "--font-box-classic", preload: false });
const tall = Anton({ subsets: ["latin"], weight: "400", variable: "--font-box-tall", preload: false });
const playful = Bagel_Fat_One({ subsets: ["latin"], weight: "400", variable: "--font-box-playful", preload: false });
const handwritten = Caveat_Brush({ subsets: ["latin"], weight: "400", variable: "--font-box-handwritten", preload: false });
const fantasy = Pirata_One({ subsets: ["latin"], weight: "400", variable: "--font-box-fantasy", preload: false });
const western = Rye({ subsets: ["latin"], weight: "400", variable: "--font-box-western", preload: false });
const space = Orbitron({ subsets: ["latin"], weight: "800", variable: "--font-box-space", preload: false });
const typewriter = Special_Elite({ subsets: ["latin"], weight: "400", variable: "--font-box-typewriter", preload: false });

export const boxFontVariables = [classic, tall, playful, handwritten, fantasy, western, space, typewriter].map((font) => font.variable).join(" ");
