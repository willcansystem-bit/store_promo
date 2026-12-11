import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Store } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { demo } from "@/lib/storepromo";
import { demoBuyerId } from "@/lib/storepromo-buyer";
import { MarketViewer } from "@/lib/storepromo-cart";
import { GoogleAccess, setDemoSignedOut, useDemoSignedOut, useMarketSession } from "./AccountAccess";
import { Marketplace } from "./Marketplace";
import { EmailAccess } from "./EmailAccess";

export function MarketAccessGate({
  children,
  pathname,
  recoveringPassword = false,
}: { children: ReactNode; pathname: string; recoveringPassword?: boolean }) {
  const session = useMarketSession({ enabled: !demo, handleCallback: false });
  const demoSignedOut = useDemoSignedOut();
  const navigate = useNavigate();
  const [requested, setRequested] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const sessionPending = !demo && session.status === "loading";
  const signedOut = demo ? demoSignedOut : !sessionPending && (session.status !== "ready" || !session.user);
  const guestAccount = signedOut && pathname === "/conta" && !recoveringPassword;
  const viewer = demo ? (demoSignedOut ? null : demoBuyerId)
    : session.status === "ready" ? session.user?.id ?? null : null;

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
    <MarketViewer.Provider value={viewer}>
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
          <DialogDescription>Entre para comprar e interagir com as ofertas.</DialogDescription>
          <GoogleAccess
            path="/conta"
            loginFailed={guestAccount && session.status === "ready" && session.loginFailed}
            emailCallback={guestAccount && session.status === "ready" && (session.emailCallback ?? false)}
          />
          {!demo && <EmailAccess />}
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
          <Link to="/privacidade" className="sp-login-dismiss text-center" onClick={() => setRequested(false)}>Privacidade</Link>
          <DialogClose asChild>
            <button type="button" className="sp-login-dismiss">Continuar navegando</button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </MarketViewer.Provider>
  );
}
