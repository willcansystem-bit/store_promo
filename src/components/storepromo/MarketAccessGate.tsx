import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Store } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { demo } from "@/lib/storepromo";
import { GoogleAccess, setDemoSignedOut, useDemoSignedOut, useMarketSession } from "./AccountAccess";
import { Marketplace } from "./Marketplace";

export function MarketAccessGate({ children, pathname }: { children: ReactNode; pathname: string }) {
  const session = useMarketSession({ enabled: !demo, handleCallback: false });
  const demoSignedOut = useDemoSignedOut();
  const navigate = useNavigate();
  const [requested, setRequested] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const sessionPending = !demo && session.status === "loading";
  const signedOut = demo ? demoSignedOut : !sessionPending && (session.status !== "ready" || !session.user);
  const guestAccount = signedOut && pathname === "/conta";

  useEffect(() => {
    if (!sessionPending && !signedOut) setRequested(false);
  }, [sessionPending, signedOut]);

  function promptForLogin(event: MouseEvent) {
    if ((!signedOut && !sessionPending) || !(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLElement>("[data-storepromo-auth]");
    if (!action) return;

    event.preventDefault();
    event.stopPropagation();
    trigger.current = action;
    setRequested(true);
  }

  function closeLogin(open: boolean) {
    if (open) return;
    setRequested(false);
    if (guestAccount) void navigate({ to: "/", replace: true });
  }

  return (
    <>
      <div onClickCapture={promptForLogin} onAuxClickCapture={promptForLogin}>
        {guestAccount ? <Marketplace /> : children}
      </div>
      <Dialog open={signedOut && (requested || guestAccount)} onOpenChange={closeLogin}>
        <DialogContent
          className="sp-login-dialog"
          onCloseAutoFocus={(event) => {
            if (!trigger.current?.isConnected) return;
            event.preventDefault();
            trigger.current.focus();
          }}
        >
          <div className="sp-login-icon"><Store size={24} strokeWidth={1.65} aria-hidden="true" /></div>
          <DialogTitle>Entre no StorePromo</DialogTitle>
          <DialogDescription>Use sua conta Google para comprar e interagir com as ofertas.</DialogDescription>
          <GoogleAccess
            path="/conta"
            loginFailed={guestAccount && session.status === "ready" && session.loginFailed}
          />
          {demo && (
            <>
              <p className="sp-login-note">Google disponível no ambiente conectado.</p>
              <button type="button" className="sp-login-dismiss" onClick={() => {
                setRequested(false);
                setDemoSignedOut(false);
              }}>
                Entrar na demonstração
              </button>
            </>
          )}
          <DialogClose asChild>
            <button type="button" className="sp-login-dismiss">Continuar navegando</button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </>
  );
}
