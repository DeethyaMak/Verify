import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

function App() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background text-foreground">
      <h1 className="text-2xl font-semibold">Verify</h1>
      <Button onClick={() => toast("UI stack installed successfully")}>
        <CheckCircle2 />
        Test toast
      </Button>
    </div>
  );
}

export default App;
