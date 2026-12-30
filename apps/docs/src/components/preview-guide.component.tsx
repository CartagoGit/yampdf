/** @jsx h */
import { h } from 'preact';
import { SiteLayout } from './site-layout.component';
import type { Locale } from '../i18n/site.constant';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { DOCS_PAGES, docsHref } from '../../../../libs/app-shell/navigation.service.ts';
import registry from '../../../preview/templates/data-variants.registry.json';

const invoice = registry.variants.find(item => item.id === 'invoice-research')!;
const instructions = {
  en: {
    title: 'Preview guide', heading: 'Edit an invoice and copy its source', open: 'Open the invoice',
    data: 'Read the invoice data', read: 'Each JSON row contains a project title, invoice number and purchase order. Copy the example and find purchaseOrder in its second row.',
    code: 'Edit and export in Pages', edit: 'Open the invoice above. In HTML, search for data-print-field="purchaseOrder". Replace the text inside that span with PO-7000. Keep the span tags.',
    copy: 'Open Summary. Select Python and Inline, find PO-7000 in the generated source and use the copy button in the source panel.',
    projection: 'Run the projection in an SDK', explain: 'When an application invokes the projection for a data row, item supplies its values and base.html supplies the invoice markup. The callback returns the HTML to render. Editing HTML in Pages changes the browser draft directly.',
  },
  es: {
    title: 'Guía de Preview', heading: 'Edita una factura y copia su código', open: 'Abrir la factura',
    data: 'Leer los datos de la factura', read: 'Cada fila JSON contiene un proyecto, un número de factura y un pedido de compra. Copia el ejemplo y busca purchaseOrder en la segunda fila.',
    code: 'Editar y exportar en Pages', edit: 'Abre la factura con el enlace superior. En HTML, busca data-print-field="purchaseOrder". Sustituye el texto dentro de ese span por PO-7000 y conserva las etiquetas.',
    copy: 'Abre Resumen. Selecciona Python y el modo en línea, busca PO-7000 en el código generado y usa el botón de copia del panel de código.',
    projection: 'Ejecutar la proyección en un SDK', explain: 'Cuando una aplicación invoca la proyección para una fila, item aporta sus valores y base.html contiene el HTML de la factura. La función devuelve el HTML que se renderiza. En Pages, editar el HTML cambia directamente el borrador del navegador.',
  },
  fr: {
    title: 'Guide de Preview', heading: 'Modifier une facture et copier son code', open: 'Ouvrir la facture',
    data: 'Lire les données de la facture', read: 'Chaque ligne JSON contient un projet, un numéro de facture et un bon de commande. Copiez l’exemple et repérez purchaseOrder dans la deuxième ligne.',
    code: 'Modifier et exporter dans Pages', edit: 'Ouvrez la facture avec le lien ci-dessus. Dans HTML, cherchez data-print-field="purchaseOrder". Remplacez le texte de cet élément span par PO-7000 en conservant les balises.',
    copy: 'Ouvrez le résumé. Sélectionnez Python et le mode en ligne, recherchez PO-7000 dans le code généré et utilisez le bouton de copie du panneau de code.',
    projection: 'Exécuter la projection avec un SDK', explain: 'Quand une application appelle la projection pour une ligne, item fournit ses valeurs et base.html contient le HTML de la facture. La fonction renvoie le HTML à rendre. Dans Pages, modifier le HTML change directement le brouillon du navigateur.',
  },
  pt: {
    title: 'Guia do Preview', heading: 'Edite uma fatura e copie o código', open: 'Abrir a fatura',
    data: 'Ler os dados da fatura', read: 'Cada linha JSON contém um projeto, um número de fatura e uma ordem de compra. Copie o exemplo e procure purchaseOrder na segunda linha.',
    code: 'Editar e exportar no Pages', edit: 'Abra a fatura no link acima. Em HTML, procure data-print-field="purchaseOrder". Substitua o texto dentro desse span por PO-7000 e mantenha as etiquetas.',
    copy: 'Abra o resumo. Selecione Python e o modo em linha, procure PO-7000 no código gerado e use o botão de cópia do painel de código.',
    projection: 'Executar a projeção num SDK', explain: 'Quando uma aplicação invoca a projeção para uma linha, item fornece os valores e base.html contém o HTML da fatura. A função devolve o HTML a renderizar. No Pages, editar o HTML altera diretamente o rascunho do navegador.',
  },
} as const;

export function PreviewGuide({ locale, base, routePath }: { locale: Locale; base: string; routePath: string }) {
  const t = instructions[locale];
  return <SiteLayout locale={locale} base={base} routePath={routePath} title={t.title}>
    <div class="preview-guide"><header class="preview-guide__intro"><h1>{t.heading}</h1>
      <AppActionLink href={docsHref(base, locale, DOCS_PAGES.preview) + '?template=invoice'}>{t.open}</AppActionLink>
    </header>
    <AppPanel id="data" aria-labelledby="guide-data"><h2 id="guide-data">{t.data}</h2><h3>{invoice.name[locale]}</h3><p>{t.read}</p>
      <div data-code-language="json" data-code-label={invoice.name[locale]}><pre><code>{JSON.stringify(invoice.data, null, 2)}</code></pre></div>
    </AppPanel>
    <AppPanel id="code" aria-labelledby="guide-code"><h2 id="guide-code">{t.code}</h2>
      <ol><li>{t.edit}</li><li>{t.copy}</li></ol>
      <h3>{t.projection}</h3><p>{t.explain}</p>
      <div data-code-language="javascript" data-code-label={t.projection}><pre><code>{registry.projection}</code></pre></div>
    </AppPanel>
  </div></SiteLayout>;
}
