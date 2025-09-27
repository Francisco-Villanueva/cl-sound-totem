import "./App.css";
import DemoDashboard from "./components/Demo";
import { ThemeProvider } from "./components/providers/ThemeProvider";

function App() {
  return (
    <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
      <DemoDashboard />
    </ThemeProvider>
  );
}

export default App;
