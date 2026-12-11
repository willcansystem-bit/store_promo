export const emailRecoveryPath = "/conta?email=recuperar";
export const emailConfirmationPath = "/conta?email=confirmar";

export function isEmailRecovery(url: URL) {
  return (
    url.pathname.replace(/\/$/, "") === "/conta" && url.searchParams.get("email") === "recuperar"
  );
}
