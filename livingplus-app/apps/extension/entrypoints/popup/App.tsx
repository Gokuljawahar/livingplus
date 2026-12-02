import { useState } from "react";

import "./App.css";

function App() {
  const [serverUrl, setServerUrl] = useState("http://localhost:3000");

  return (
    <div style={{ padding: 16, minWidth: 280 }}>
      <h2>LivingPlus Quick Access</h2>
      <p style={{ fontSize: 12, opacity: 0.8 }}>
        Open PG Discovery, Owner Console, or Resident Portal.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
        <input
          value={serverUrl}
          onChange={(e) => setServerUrl(e.target.value)}
          placeholder="App URL"
          style={{ padding: 6 }}
        />
        <a href={serverUrl} target="_blank" rel="noreferrer">
          Open LivingPlus
        </a>
      </div>
    </div>
  );
}

export default App;
