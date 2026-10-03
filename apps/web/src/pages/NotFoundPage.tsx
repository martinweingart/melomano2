import { Link } from "react-router";
import { Empty } from "../components/states";

export function NotFoundPage() {
  return (
    <Empty>
      Esta página no existe.{" "}
      <Link to="/" className="text-accent hover:underline">
        Volver a la biblioteca
      </Link>
    </Empty>
  );
}
