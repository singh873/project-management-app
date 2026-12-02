import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import Overview from "../components/Overview";

export default function OverviewPage() {
  const { user } = useOutletContext();
  const [error, setError] = useState("");
  return (
    <>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      <Overview user={user} onError={setError} />
    </>
  );
}
