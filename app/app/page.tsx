import { backend, price, reviewing } from "@/lib/backend";
import { redirect } from "next/navigation";
import Workspace from "./workspace";
export default async function App() {
  if (
    !(await reviewing()) &&
    !(await (await backend(undefined, true)).auth.getUser()).data.user
      ?.email_confirmed_at
  )
    redirect("/entrar");
  return <Workspace price={await price()} />;
}
