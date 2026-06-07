const fs = require("fs");
const path = require("path");
const { globSync } = require("glob");
const parser = require("@babel/parser");
const traverse = require("@babel/traverse").default;

const projectRoot = path.resolve(process.argv[2] || ".");

const report = {
  project: path.basename(projectRoot),
  pages: [],
  components: [],
  contexts: [],
  routes: [],
  apis: [],
  envs: [],
  vulnerabilities: [],
  dependencies: [],
  files: {}
};

function normalizePath(file) {
  return file.replaceAll("\\", "/");
}

function parseFile(file) {
  try {
    const code = fs.readFileSync(file, "utf8");

    const ast = parser.parse(code, {
      sourceType: "module",
      plugins: [
        "jsx",
        "typescript",
        "classProperties",
        "optionalChaining",
        "nullishCoalescingOperator"
      ]
    });

    const fileInfo = {
      imports: [],
      exports: [],
      states: 0,
      effects: 0,
      memos: 0,
      callbacks: 0,
      contexts: 0,
      fetches: 0,
      axios: 0,
      supabase: 0
    };

    traverse(ast, {
      ImportDeclaration({ node }) {
        const source = node.source.value;

        fileInfo.imports.push(source);

        if (source.includes("axios")) {
          fileInfo.axios++;
        }

        if (source.includes("supabase")) {
          fileInfo.supabase++;
        }
      },

      ExportDefaultDeclaration() {
        fileInfo.exports.push("default");
      },

      CallExpression({ node }) {
        const callee = node.callee;

        if (callee.name === "useState")
          fileInfo.states++;

        if (callee.name === "useEffect")
          fileInfo.effects++;

        if (callee.name === "useMemo")
          fileInfo.memos++;

        if (callee.name === "useCallback")
          fileInfo.callbacks++;

        if (callee.name === "fetch") {
          fileInfo.fetches++;

          report.apis.push({
            type: "fetch",
            file
          });
        }

        if (
          callee.type === "MemberExpression" &&
          callee.object &&
          callee.object.name === "axios"
        ) {
          fileInfo.axios++;

          report.apis.push({
            type: "axios",
            file
          });
        }

        if (
          callee.type === "MemberExpression" &&
          callee.property &&
          callee.property.name === "from"
        ) {
          fileInfo.supabase++;

          report.apis.push({
            type: "supabase",
            file
          });
        }
      }
    });

    report.files[file] = fileInfo;
  } catch (err) {
    console.log("\nERRO:");
    console.log(file);
    console.log(err.message);
  }
}

console.log("\n========================");
console.log("ANALISADOR DE PROJETO");
console.log("========================");

console.log("\nProjeto:");
console.log(projectRoot);

const packagePath = path.join(
  projectRoot,
  "package.json"
);

if (!fs.existsSync(packagePath)) {
  console.error(
    "\npackage.json não encontrado:"
  );

  console.error(packagePath);

  process.exit(1);
}

const packageJson = JSON.parse(
  fs.readFileSync(packagePath, "utf8")
);

report.dependencies = Object.keys(
  packageJson.dependencies || {}
);

const sourceFiles = globSync(
  path.join(
    projectRoot,
    "src/**/*.{js,jsx,ts,tsx}"
  )
);

console.log(
  `\nArquivos encontrados: ${sourceFiles.length}`
);

sourceFiles.forEach(file => {
  parseFile(file);

  const relative = normalizePath(
    file.replace(projectRoot, "")
  );

  if (relative.includes("/pages/")) {
    report.pages.push(relative);
  }

  if (
    relative.includes("/components/")
  ) {
    report.components.push(relative);
  }

  if (
    relative.includes("/context/") ||
    relative.includes("/contexts/")
  ) {
    report.contexts.push(relative);
  }
});

const appFile = sourceFiles.find(file =>
  file.includes("App.")
);

if (appFile) {
  const appCode = fs.readFileSync(
    appFile,
    "utf8"
  );

  const routeRegex =
    /path=["'`]([^"'`]+)["'`]/g;

  let match;

  while (
    (match = routeRegex.exec(appCode))
  ) {
    report.routes.push(match[1]);
  }
}

const envFiles = globSync(
  path.join(projectRoot, "**/.env*")
);

envFiles.forEach(file => {
  report.envs.push(
    normalizePath(file)
  );
});

if (envFiles.length > 0) {
  report.vulnerabilities.push(
    "Arquivos .env encontrados"
  );
}

const markdown = `
# RELATÓRIO TÉCNICO

Projeto: ${report.project}

---

## Resumo

- Dependências: ${report.dependencies.length}
- Páginas: ${report.pages.length}
- Componentes: ${report.components.length}
- Contexts: ${report.contexts.length}
- Rotas: ${report.routes.length}
- APIs detectadas: ${report.apis.length}
- Arquivos analisados: ${Object.keys(report.files).length}

---

## Dependências

${report.dependencies.map(x => `- ${x}`).join("\n")}

---

## Rotas

${report.routes.map(x => `- ${x}`).join("\n")}

---

## Páginas

${report.pages.map(x => `- ${x}`).join("\n")}

---

## Componentes

${report.components.map(x => `- ${x}`).join("\n")}

---

## Contexts

${report.contexts.map(x => `- ${x}`).join("\n")}

---

## APIs

${report.apis
  .map(
    api =>
      `- ${api.type} (${normalizePath(api.file)})`
  )
  .join("\n")}

---

## Variáveis de Ambiente

${report.envs
  .map(x => `- ${x}`)
  .join("\n")}

---

## Possíveis Fragilidades

${report.vulnerabilities
  .map(x => `- ${x}`)
  .join("\n")}

---

## Arquivos Analisados

${Object.entries(report.files)
  .map(([file, data]) => {
    return `
### ${normalizePath(file)}

- Imports: ${data.imports.length}
- useState: ${data.states}
- useEffect: ${data.effects}
- useMemo: ${data.memos}
- useCallback: ${data.callbacks}
- Fetch: ${data.fetches}
- Axios: ${data.axios}
- Supabase: ${data.supabase}
`;
  })
  .join("\n")}
`;

const outputFile = path.join(
  projectRoot,
  "RELATORIO.md"
);

fs.writeFileSync(outputFile, markdown);

console.log("\n========================");
console.log("ANÁLISE FINALIZADA");
console.log("========================");

console.log(
  `Arquivos: ${Object.keys(report.files).length}`
);

console.log(
  `Componentes: ${report.components.length}`
);

console.log(
  `Páginas: ${report.pages.length}`
);

console.log(
  `Contexts: ${report.contexts.length}`
);

console.log(
  `Rotas: ${report.routes.length}`
);

console.log(
  `APIs: ${report.apis.length}`
);

console.log(
  `\nRelatório gerado em:\n${outputFile}`
);