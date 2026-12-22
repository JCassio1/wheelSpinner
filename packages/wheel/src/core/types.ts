export type WheelEntry = {
  id: string;
  label: string;
  weight?: number;
  color?: string;
  imageUrl?: string;
  disabled?: boolean;
  meta?: Record<string, unknown>;
};

export type WheelEntryInput = string | (Omit<WheelEntry, "id"> & { id?: string });

export type EasingName = "easeInOut" | "natural" | "easeOutCubic" | "easeOutQuart" | "easeOutBack";

export type PointerPosition = "right" | "top";

export type SoundSettings = {
  enabled: boolean;
  tickUrl?: string;
  winUrl?: string;
  cheer: boolean;
  volume: number;
};

export type WheelSettings = {
  spinDurationMs: number;
  minFullRotations: number;
  easing: EasingName;
  shuffleOnLoad: boolean;
  autoRemoveWinner: boolean;
  allowDuplicates: boolean;
  showWinnerModal: boolean;
  confetti: boolean;
  sound: SoundSettings;
  palette: string[];
  textColor?: "auto" | string;
  centerImageUrl?: string;
  pointerPosition: PointerPosition;
  maxVisibleLabels: number;
  equalSlices: boolean;
};

export type WheelSettingsInput = Partial<Omit<WheelSettings, "sound">> & {
  sound?: Partial<SoundSettings>;
};

export type SpinSource = "client-random" | "controlled";

export type SpinResult = {
  winner: WheelEntry;
  index: number;
  spinId: string;
  startedAt: number;
  endedAt: number;
  source: SpinSource;
};

export type SpinContext = {
  spinId: string;
  entries: WheelEntry[];
};
