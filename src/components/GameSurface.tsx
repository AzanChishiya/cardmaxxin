import { UnoSurface } from "./surfaces/UnoSurface";
import { BluffSurface } from "./surfaces/BluffSurface";
import { TeenPattiSurface } from "./surfaces/TeenPattiSurface";
import { TrumpsSurface } from "./surfaces/TrumpsSurface";
import { SequenceSurface } from "./surfaces/SequenceSurface";
import type { SurfaceProps } from "./surfaces/types";

export function GameSurface(props: SurfaceProps) {
  switch (props.view.gameId) {
    case "uno":
      return <UnoSurface {...props} />;
    case "bluff":
      return <BluffSurface {...props} />;
    case "teenpatti":
      return <TeenPattiSurface {...props} />;
    case "trumps":
      return <TrumpsSurface {...props} />;
    case "sequence":
      return <SequenceSurface {...props} />;
    default:
      return null;
  }
}
