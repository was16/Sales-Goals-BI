import { defineTexts } from "@/lib/texts";

export const productsTexts = defineTexts({
  en: {
    title: "Products and services",
    description:
      "What the team sells. The price fills in when someone records a sale, and can be changed there. The code identifies the product in the sales webhook.",
    none: "No products yet. Every sale says what was sold, so create the first one before recording sales.",
    product: "Product",
    price: "Price",
    name: "Name",
    code: "Code",
    codeHint: "Leave it empty to create one.",
    isArchived: "Archived",

    add: "New product",
    addDescription: "A product or a service, with the price that fills in on each sale.",
    create: "Create product",
    edit: "Edit",
    editTitle: "Edit product",
    editDescription: "A new price or code applies only to the next sales.",
    editProduct: (name: string) => `Edit ${name}`,
    save: "Save product",
    archive: "Archive",
    archiveProduct: (name: string) => `Archive ${name}`,
    restore: "Restore",
    restoreProduct: (name: string) => `Restore ${name}`,

    created: (name: string) => `${name} created.`,
    saved: (name: string) => `${name} saved.`,
    archived: "Product archived.",
    restored: "Product restored.",
  },
  "pt-BR": {
    title: "Produtos e serviços",
    description:
      "O que a equipe vende. O preço é preenchido quando alguém registra uma venda e pode ser mudado ali. O código identifica o produto no webhook de vendas.",
    none: "Nenhum produto ainda. Toda venda diz o que foi vendido, então crie o primeiro antes de registrar vendas.",
    product: "Produto",
    price: "Preço",
    name: "Nome",
    code: "Código",
    codeHint: "Deixe vazio para o app criar um.",
    isArchived: "Arquivado",

    add: "Novo produto",
    addDescription: "Um produto ou serviço, com o preço que é preenchido em cada venda.",
    create: "Criar produto",
    edit: "Editar",
    editTitle: "Editar produto",
    editDescription: "Um novo preço ou código só vale para as próximas vendas.",
    editProduct: (name) => `Editar ${name}`,
    save: "Salvar produto",
    archive: "Arquivar",
    archiveProduct: (name) => `Arquivar ${name}`,
    restore: "Restaurar",
    restoreProduct: (name) => `Restaurar ${name}`,

    created: (name) => `O produto ${name} foi criado.`,
    saved: (name) => `O produto ${name} foi salvo.`,
    archived: "Produto arquivado.",
    restored: "Produto restaurado.",
  },
});
