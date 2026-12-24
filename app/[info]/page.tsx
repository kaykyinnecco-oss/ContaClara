import { notFound } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/common";
const pages = {
  suporte: [
    "Suporte",
    "Como obter a conta certa",
    "Baixe a segunda via digital pelo aplicativo ou site da distribuidora. Use o PDF original de até 8 páginas e 8 MB, com texto selecionável e sem senha. Se tiver apenas uma foto, escolha Preencher manualmente.",
    "Por que não há uma estimativa?",
    "A geração precisa corresponder às datas de leitura. O valor em reais também depende da injeção física e das tarifas verificadas para seu município e perfil.",
    "Não consigo entrar",
    "Use Esqueci minha senha na tela de entrada e abra o link no mesmo navegador. Confira o spam. Para instalar, use Adicionar à tela de início ou Instalar aplicativo no menu do navegador.",
  ],
  privacidade: [
    "Privacidade",
    "Dados da conta",
    "O Supabase autentica seu e-mail e sua senha. Cookies mantêm sua sessão e permitem confirmar o e-mail no mesmo navegador. Use Sair ao terminar em um aparelho compartilhado.",
    "Dados da fatura",
    "A leitura do PDF é local. O servidor recebe os dados de consumo e cobrança, datas, município quando identificado e um código derivado da instalação e do usuário. Não enviamos o PDF, nome, CPF ou endereço da fatura. O histórico autorizado fica no Supabase nos Estados Unidos.",
    "Seu controle",
    "Sem marcar a opção de salvar, o resumo fica apenas na sessão de análise. Exclua resumos salvos em Contas anteriores. Ao compartilhar, você escolhe o destino. A leitura em voz alta utiliza o recurso de voz do aparelho.",
  ],
  termos: [
    "Termos de uso",
    "Finalidade",
    "O Conta Clara ajuda a interpretar contas de distribuidoras brasileiras. Use documentos próprios ou autorizados. A estimativa completa atende à modalidade residencial B1 convencional em um imóvel sem bateria ou rateio.",
    "Como interpretar o resultado",
    "As estimativas dependem da precisão da fatura e da geração informada. Confira sempre o documento original. O serviço não monitora equipamentos nem substitui a distribuidora para contestação de valores.",
    "Assinatura",
    "O acesso à análise exige assinatura ativa desde a primeira fatura. Criar uma conta não contrata o plano nem gera cobrança. A contratação mensal depende da aceitação das condições de pagamento.",
  ],
};
export function generateStaticParams() {
  return Object.keys(pages).map((info) => ({ info }));
}
export default async function Info({
  params,
}: {
  params: Promise<{ info: string }>;
}) {
  const { info } = await params;
  if (!Object.hasOwn(pages, info)) notFound();
  const [title, ...rest] = pages[info as keyof typeof pages];
  return (
    <main className="workspace stack" style={{ paddingBlock: 36 }}>
      <Brand />
      <article className="card stack">
        <h1>{title}</h1>
        {rest.map((s, i) =>
          i % 2 ? <p key={s}>{s}</p> : <h2 key={s}>{s}</h2>,
        )}
        <Link className="btn" href="/app">
          Meu acesso
        </Link>
        <Link className="link" href="/">
          Voltar ao início
        </Link>
      </article>
    </main>
  );
}
