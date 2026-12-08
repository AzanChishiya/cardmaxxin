import type { GameAction, GameView } from "../../games/types";

export interface SurfaceProps {
  view: GameView;
  names: string[];
  busy: boolean;
  onAction: (action: GameAction) => void;
}
