// A page to try the template builder while working on it: `yarn playground`, then http://127.0.0.1:3399.
// The data is made up and neutral (an order with items); real catalogues and records live in the apps that use the
// builder. The design is kept in this browser's localStorage.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CmsTemplateBuilder, type CmsDesign, type CmsVariableGroup } from "../src/template-builder";
import { PUCK_VERSION } from "../src/template-builder/version";
import "../src/template-builder/style.css";

const variables: CmsVariableGroup[] = [
  {
    id: "order",
    label: "Order",
    variables: [
      { key: "order.number", label: "Order no.", type: "text", example: "SO-1001" },
      { key: "order.date", label: "Order date", type: "date", example: "2026-01-15" },
      { key: "order.customer", label: "Customer", type: "text", example: "Example Traders" },
      { key: "order.currency", label: "Currency", type: "currency", example: "USD" },
      { key: "order.total", label: "Total", type: "amount", currency_key: "order.currency", example: 1250.5 },
      { key: "order.weight", label: "Gross weight", type: "number", unit_key: "order.weight_unit", example: 840 },
      { key: "order.weight_unit", label: "Weight unit", type: "text", example: "KGS" },
      {
        key: "order.items",
        label: "Items",
        type: "list",
        fields: [
          { key: "item.name", label: "Item", type: "text", example: "Bolts" },
          { key: "item.qty", label: "Qty", type: "number", example: 40 },
          { key: "item.price", label: "Price", type: "amount", currency_key: "order.currency", example: 2.5 },
        ],
      },
    ],
  },
] as CmsVariableGroup[];

const KEY = "editor-hub-playground";
const blank: CmsDesign = { engine: "puck", engine_version: PUCK_VERSION, content: { root: { props: {} }, content: [] } } as unknown as CmsDesign;
const load = (): CmsDesign => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "") as CmsDesign;
  } catch {
    return blank;
  }
};

function Playground() {
  const [design, setDesign] = useState<CmsDesign>(load);
  return (
    <CmsTemplateBuilder
      value={design}
      onChange={(next) => {
        setDesign(next);
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          // Storage can be full or blocked; the playground still works without it.
        }
      }}
      variables={variables}
      height="100vh"
    />
  );
}

createRoot(document.getElementById("root")!).render(<Playground />);
