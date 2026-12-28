import {KeyColorPair} from 'src/types/keyboard-rendering';

export type Theme = {
  alpha: KeyColorPair;
  mod: KeyColorPair;
  accent: KeyColorPair;
  glow: string[];
};

// Ice, 30% tint. The accent is 70% white and 30% #249fff in sRGB.
// Keep the ambient light dimmer than the control highlights on the near-black base.
export const HALO = {
  base: '#050308',
  text: '#f4f7fb',
  muted: '#a4adbb',
  label: '#9aa5b5',
  accent: '#bde2ff',
  onAccent: '#0b1119',
  edge: '#7cc3ff',
  tone: '#9bd2ff',
  ambient: '#3b5c87',
  line: '#2b3947',
  track: '#283441',
  entry: '#080a10',
  selected: '#1b242e',
  surface: '#0c0e14',
};

// All VIA key palettes use the same Toffee control colours. The glow controls
// read the shine pair, glow pair, border, panel, button and shadow in this order.
const controlGlow = [
  HALO.edge + '80', HALO.accent + 'a6', HALO.edge, HALO.accent,
  HALO.line, HALO.entry, HALO.surface, HALO.edge + '26',
];

export const THEMES = {
  ...{
    OLIVIA_DARK: {
      alpha: {c: '#1c242a', t: '#dce7f0'},
      mod: {c: '#1c242a', t: '#ffffff'},
      accent: {c: HALO.accent, t: HALO.onAccent},
      glow: controlGlow,
    },
    OLIVE: {
      alpha: {
        t: '#66665A',
        c: '#D9D7C4',
      },
      mod: {
        c: '#66665A',
        t: '#9DA183',
      },
      accent: {
        c: '#9DA183',
        t: '#66665A',
      },
      glow: controlGlow,
    },
    OLIVE_DARK: {
      alpha: {
        c: '#66665A',
        t: '#9DA183',
      },
      mod: {
        c: '#66665A',
        t: '#9DA183',
      },
      accent: {
        c: '#9DA183',
        t: '#66665A',
      },
      glow: controlGlow,
    },
    OLNY: {
      alpha: {
        c: '#c20018',
        t: '#cfa174',
      },
      mod: {
        c: '#c20018',
        t: '#cfa174',
      },
      accent: {
        t: '#c20018',
        c: '#cfa174',
      },
      glow: controlGlow,
    },
    GREG: {
      alpha: {
        c: '#f8c200',
        t: '#393b3b',
      },
      mod: {
        c: '#f7f2ea',
        t: '#393b3b',
      },
      accent: {
        c: '#171718',
        t: '#393b3b',
      },
      glow: controlGlow,
    },
    CARBON_BLACK_A: {
      alpha: {
        c: '#788194',
        t: '#f3f3f3',
      },
      mod: {
        c: '#3b3b3e',
        t: '#f3f3f3',
      },
      accent: {
        c: '#e66b67',
        t: '#f3f3f3',
      },
      glow: controlGlow,
    },
    CARBON_BLACK_B: {
      alpha: {
        c: '#3b3b3e',
        t: '#f3f3f3',
      },
      mod: {
        c: '#788194',
        t: '#f3f3f3',
      },
      accent: {
        c: '#e66b67',
        t: '#f3f3f3',
      },
      glow: controlGlow,
    },
    SILVER_GREY_A: {
      alpha: {
        c: '#b2b3b8',
        t: '#f3f3f3',
      },
      mod: {
        c: '#838589',
        t: '#f3f3f3',
      },
      accent: {
        c: '#e8db5d',
        t: '#3d3125',
      },
      glow: controlGlow,
    },
    SILVER_GREY_B: {
      alpha: {
        c: '#838589',
        t: '#f3f3f3',
      },
      mod: {
        c: '#b2b3b8',
        t: '#f3f3f3',
      },
      accent: {
        c: '#e8db5d',
        t: '#3d3125',
      },
      glow: controlGlow,
    },
    NAVY_BLUE_A: {
      alpha: {
        c: '#547be8',
        t: '#f3f3f3',
      },
      mod: {
        c: '#49599f',
        t: '#f3f3f3',
      },
      accent: {
        c: '#4dcfe0',
        t: '#f3f3f3',
      },
      glow: controlGlow,
    },
    NAVY_BLUE_B: {
      alpha: {
        c: '#49599f',
        t: '#f3f3f3',
      },
      mod: {
        c: '#547be8',
        t: '#f3f3f3',
      },
      accent: {
        c: '#4dcfe0',
        t: '#f3f3f3',
      },
      glow: controlGlow,
    },
    FENDAI: {
      alpha: {
        c: '#f0ebec',
        t: '#07010f',
      },
      mod: {
        c: '#f0ebec',
        t: '#56395c',
      },
      accent: {
        c: '#fc5d75',
        t: '#56395c',
      },
      glow: controlGlow,
    },
    HONEY_MILK: {
      alpha: {
        c: '#fffff8',
        t: '#07010f',
      },
      mod: {
        c: '#fffff8',
        t: '#07010f',
      },
      accent: {
        c: '#f8b140',
        t: '#07010f',
      },
      glow: controlGlow,
    },
    MATCHA: {
      alpha: {
        c: '#e8e8df',
        t: '#4e475c',
      },
      mod: {
        c: '#828572',
        t: '#4e475c',
      },
      accent: {
        c: '#828572',
        t: '#4e475c',
      },
      glow: controlGlow,
    },
    BLACK_GREY: {
      alpha: {
        c: '#7e8293',
        t: '#a5cbe6',
      },
      mod: {
        c: '#364352',
        t: '#eff3f2',
      },
      accent: {
        c: '#364352',
        t: '#eff3f2',
      },
      glow: controlGlow,
    },
    WHITE_GREEN: {
      alpha: {
        c: '#fefefe',
        t: '#272727',
      },
      mod: {
        c: '#275c65',
        t: '#d0eae8',
      },
      accent: {
        c: '#275c65',
        t: '#d0eae8',
      },
      glow: controlGlow,
    },
    WHITE: {
      alpha: {
        c: '#fefefe',
        t: '#272727',
      },
      mod: {
        c: '#fefefe',
        t: '#272727',
      },
      accent: {
        c: '#fefefe',
        t: '#272727',
      },
      glow: controlGlow,
    },
    BLACK: {
      alpha: {
        c: '#272727',
        t: '#fefefe',
      },
      mod: {
        c: '#272727',
        t: '#fefefe',
      },
      accent: {
        c: '#272727',
        t: '#fefefe',
      },
      glow: controlGlow,
    },
    BLACK_AND_WHITE: {
      alpha: {
        c: '#fefefe',
        t: '#272727',
      },
      mod: {
        c: '#272727',
        t: '#fefefe',
      },
      accent: {
        c: '#272727',
        t: '#fefefe',
      },
      glow: controlGlow,
    },
    CLASSIC_GREY: {
      alpha: {
        c: '#fcfcfc',
        t: '#1a1a1a',
      },
      mod: {
        c: '#a0a0a0',
        t: '#1a1a1a',
      },
      accent: {
        c: '#a0a0a0',
        t: '#1a1a1a',
      },
      glow: controlGlow,

    },
  },
};
