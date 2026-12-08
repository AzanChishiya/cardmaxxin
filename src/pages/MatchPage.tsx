import { useParams } from "react-router-dom";
import { ServerTable } from "../components/ServerTable";

export default function MatchPage() {
  const { id } = useParams();
  if (!id) return null;
  return (
    <div className="page playpage">
      <ServerTable matchId={id} />
    </div>
  );
}
