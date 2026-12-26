import { salesEnabled } from "@/lib/payments";
import { account } from "@/lib/backend";
import { redirect } from "next/navigation";
import Workspace from "./workspace";
export default async function App() {
  const access = await account(true);
  if (access && !access.paid && salesEnabled) redirect("/assinatura");
  if (!access?.paid) redirect(access ? "/entrar?restrito=1" : "/entrar");
  return <Workspace key={access.id} />;
}
