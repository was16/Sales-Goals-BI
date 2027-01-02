import type { ReactNode } from "react";
import { defineTexts } from "@/lib/texts";

export const authTexts = defineTexts({
  en: {
    slogan: "Every sale, closer to the goal.",
    email: "Email",

    signIn: "Sign in",
    signInTitle: "Welcome back",
    signInDescription: "Sign in to follow the goals of your team.",
    badConfirmation:
      "This confirmation link is invalid or has expired. If you already confirmed your email, sign in.",
    password: "Password",
    newHere: "New here?",
    createAnAccount: "Create an account",

    signUpDescription: "Track goals and sales with your team.",
    newPassword: "Password (at least 8 characters)",
    createAccount: "Create account",
    hasAccount: "Already have an account?",
    checkInbox: (email: ReactNode) => (
      <>
        Check your inbox. If {email} does not have an account yet, we sent it a confirmation link.
      </>
    ),
  },
  "pt-BR": {
    slogan: "Cada venda, mais perto da meta.",
    email: "Email",

    signIn: "Entrar",
    signInTitle: "Que bom ver você de novo",
    signInDescription: "Entre para acompanhar as metas da sua equipe.",
    badConfirmation:
      "Este link de confirmação é inválido ou expirou. Se você já confirmou seu email, entre.",
    password: "Senha",
    newHere: "Primeira vez aqui?",
    createAnAccount: "Criar uma conta",

    signUpDescription: "Acompanhe metas e vendas com a sua equipe.",
    newPassword: "Senha (pelo menos 8 caracteres)",
    createAccount: "Criar conta",
    hasAccount: "Já tem uma conta?",
    checkInbox: (email) => (
      <>
        Confira sua caixa de entrada. Se {email} ainda não tem uma conta, enviamos um link de
        confirmação para esse endereço.
      </>
    ),
  },
});
