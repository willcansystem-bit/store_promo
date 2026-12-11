import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailAccess, RecoverPassword } from "@/components/storepromo/EmailAccess";

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("@/lib/storepromo", () => ({ storepromoClient: () => ({ auth }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(window.history.state, "", "/");
});

function openEmailLogin() {
  render(<EmailAccess />);
  fireEvent.click(screen.getByRole("button", { name: "Entrar com e-mail" }));
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "cliente@example.test" } });
}

describe("Login por e-mail do StorePromo", () => {
  it("envia as credenciais e informa quando o e-mail ainda precisa ser confirmado", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
    openEmailLogin();
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-ficticia" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Confirme seu e-mail");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "cliente@example.test",
      password: "senha-ficticia",
    });
  });

  it("cadastra a conta com retorno para Minha conta", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    openEmailLogin();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-ficticia" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(await screen.findByRole("status")).toHaveTextContent("ativar a conta");
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "cliente@example.test",
      password: "senha-ficticia",
      options: { emailRedirectTo: new URL("/conta?email=confirmar", window.location.origin).href },
    });
  });

  it("pede o link de recuperação sem revelar se o endereço tem conta", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    openEmailLogin();
    fireEvent.click(screen.getByRole("button", { name: "Esqueci minha senha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar link de recuperação" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Se o e-mail estiver cadastrado");
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("cliente@example.test", {
      redirectTo: new URL("/conta?email=recuperar", window.location.origin).href,
    });
  });
});

describe("Redefinição de senha", () => {
  it("exige um código de recuperação antes de exibir o formulário", async () => {
    window.history.replaceState(null, "", "/conta?email=recuperar&code=outro-fluxo");
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: "buyer" } }, redirectType: null },
      error: null,
    });
    render(<RecoverPassword />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Link inválido");
    expect(screen.queryByLabelText("Nova senha")).toBeNull();
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?email=recuperar");
  });

  it("valida a confirmação e salva somente para a conta recuperada", async () => {
    const session = { user: { id: "buyer" } };
    window.history.replaceState(null, "", "/conta?email=recuperar&code=validado&sb_flow_id=fluxo");
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session, redirectType: "recovery" },
      error: null,
    });
    auth.getSession.mockResolvedValue({ data: { session } });
    auth.updateUser.mockResolvedValue({ error: null });
    render(<RecoverPassword />);

    fireEvent.change(await screen.findByLabelText("Nova senha"), {
      target: { value: "nova-senha" },
    });
    fireEvent.change(screen.getByLabelText("Confirme a senha"), {
      target: { value: "outra-senha" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(screen.getByRole("alert")).toHaveTextContent("As senhas precisam ser iguais");
    expect(auth.updateUser).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirme a senha"), {
      target: { value: "nova-senha" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Senha atualizada");
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("validado", { flowId: "fluxo" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "nova-senha" });
  });

  it("encerra a edição se a sessão passar a pertencer a outra conta", async () => {
    window.history.replaceState(null, "", "/conta?email=recuperar&code=validado");
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: "buyer" } }, redirectType: "recovery" },
      error: null,
    });
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: "outra" } } } });
    render(<RecoverPassword />);
    fireEvent.change(await screen.findByLabelText("Nova senha"), {
      target: { value: "nova-senha" },
    });
    fireEvent.change(screen.getByLabelText("Confirme a senha"), {
      target: { value: "nova-senha" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Link inválido");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});
