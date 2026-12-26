import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import DiaADia from "./pages/DiaADia";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { OperatorProvider } from "./contexts/OperatorContext";
import { AppShell } from "./components/AppShell";
import { LoginGate } from "./components/LoginGate";
import Painel from "./pages/Painel";
import Previsao from "./pages/Previsao";
import PrevisaoDia from "./pages/PrevisaoDia";
import Historico from "./pages/Historico";
import Equipe from "./pages/Equipe";
import Remanescentes from "./pages/Remanescentes";
import RemanescenteDia from "./pages/RemanescenteDia";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Painel} />
      <Route path="/previsao" component={Previsao} />
      <Route path="/previsao/:date" component={PrevisaoDia} />
      <Route path="/historico" component={Historico} />
      <Route path="/remanescentes" component={Remanescentes} />
      <Route path="/remanescentes/:date" component={RemanescenteDia} />
      <Route path="/equipe" component={Equipe} />
      <Route path="/dia-a-dia" component={DiaADia} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <OperatorProvider>
            <LoginGate>
              <AppShell>
                <Router />
              </AppShell>
            </LoginGate>
          </OperatorProvider>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
