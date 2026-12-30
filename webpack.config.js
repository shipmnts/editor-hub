const path = require("path");
const webpack = require("webpack");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const MinimizerPlugin = require("minimizer-webpack-plugin");

const babel = {
  loader: "babel-loader",
  options: { presets: ["@babel/preset-env", "@babel/preset-react"] },
};

// Keep third-party license comments inside the bundle, as webpack 4 did, so apps that bundle
// editor-hub carry them into their own builds instead of losing a separate LICENSE.txt file.
const keepLicenseComments = () => ({
  minimizer: [
    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
      minimizerOptions: { compress: { passes: 2 } },
      extractComments: false,
    }),
  ],
});

// Some ESM packages import without file extensions; webpack 5 would otherwise require them.
const relaxEsmResolution = { test: /\.m?js$/, resolve: { fullySpecified: false } };

const richText = {
  name: "rich-text",
  entry: "./index.js",
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "index.js",
    library: { name: "bob", type: "umd", umdNamedDefine: true },
    globalObject: "this",
    // Same as webpack 4: asset URLs stay relative to the bundle instead of being computed at runtime.
    publicPath: "",
    assetModuleFilename: "[hash][ext]",
  },
  watchOptions: {
    aggregateTimeout: 300,
    poll: 1000,
    ignored: /node_modules/,
  },
  module: {
    rules: [
      relaxEsmResolution,
      {
        // Quill's source mixes `import` with `module.exports` here (its own build runs Babel). Webpack makes `exports`
        // read-only in an ES module, so the bundle throws on load unless this file is compiled to CommonJS first.
        test: path.resolve(__dirname, "node_modules/quill/ui/icons.js"),
        use: {
          loader: "babel-loader",
          options: {
            babelrc: false,
            configFile: false,
            presets: [["@babel/preset-env", { modules: "commonjs", targets: { esmodules: true } }]],
          },
        },
      },
      { test: /\.(js|jsx)$/, exclude: /node_modules/, use: babel },
      {
        test: /\.scss$/,
        use: ["css-loader", "resolve-url-loader", { loader: "sass-loader", options: { sourceMap: true } }],
      },
      {
        test: /\.(jpg|png|gif)$/i,
        include: /src/,
        type: "asset",
        parser: { dataUrlCondition: { maxSize: 8192 } },
      },
      { test: /\.css$/, use: ["style-loader", "css-loader"] },
      { test: /\.(ts|tsx)$/, exclude: /node_modules/, use: "ts-loader" },
      { test: /\.(html|svg)$/, use: [{ loader: "html-loader", options: { minimize: true } }] },
    ],
  },
  externals: {
    react: "react",
    "react-dom": "react-dom",
  },
  resolve: {
    extensions: [".js", ".jsx", ".ts"],
    // quill 2.0.0-dev.3's main is a webpack dev build with one eval() per module, which needs 'unsafe-eval' in the
    // apps' CSP. Build Quill from its source instead.
    alias: { quill$: path.resolve(__dirname, "node_modules/quill/quill.js") },
  },
  optimization: keepLicenseComments(),
  performance: { hints: false },
};

const templateBuilderOutDir = path.resolve(__dirname, "dist/template-builder");

const reactExternals = ["react", "react-dom", "react/jsx-runtime", "react-dom/client", "react-dom/server"];

const templateBuilderRules = [
  relaxEsmResolution,
  { test: /[\\/]@puckeditor[\\/]core[\\/]dist[\\/].*\.m?js$/, use: path.resolve(__dirname, "webpack/strip-remote-font-loader.js") },
  {
    test: /\.(ts|tsx)$/,
    exclude: /node_modules/,
    use: {
      loader: "ts-loader",
      options: {
        configFile: "tsconfig.template-builder.json",
        onlyCompileBundledFiles: true,
        compilerOptions: { declaration: false },
      },
    },
  },
];

// Puck is bundled into one file per format so consumers never resolve its dependencies themselves.
const templateBuilder = (name, filename, libraryType, externalsType) => ({
  name,
  target: ["web", "es2020"],
  entry: "./src/template-builder/index.ts",
  output: {
    path: templateBuilderOutDir,
    filename,
    library: { type: libraryType },
    ...(libraryType === "module" ? { module: true, chunkFormat: "module" } : {}),
  },
  externalsType,
  externals: reactExternals,
  module: { rules: templateBuilderRules },
  resolve: { extensions: [".ts", ".tsx", ".js", ".mjs"] },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
  optimization: keepLicenseComments(),
  performance: { hints: false },
});

// The CSS-only entry makes webpack emit an empty style.js next to style.css; drop it.
class DropCssEntryScript {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("DropCssEntryScript", (compilation) => {
      compilation.hooks.processAssets.tap(
        { name: "DropCssEntryScript", stage: webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE },
        () => compilation.deleteAsset("style.js")
      );
    });
  }
}

const templateBuilderCss = {
  name: "template-builder-css",
  entry: { style: "./src/template-builder/style.css" },
  output: { path: templateBuilderOutDir, filename: "[name].js" },
  module: { rules: [{ test: /\.css$/, use: [MiniCssExtractPlugin.loader, "css-loader"] }] },
  plugins: [new MiniCssExtractPlugin({ filename: "style.css" }), new DropCssEntryScript()],
  performance: { hints: false },
};

// The Node build of server.ts, for the tests only: renders a design to HTML with react-dom/server. Puck and the browser-only builder are
// never part of it; React stays a peer dependency like the browser builds.
const templateBuilderServer = {
  name: "template-builder-server",
  target: "node20",
  entry: "./src/template-builder/server.ts",
  output: { path: templateBuilderOutDir, filename: "server.cjs", library: { type: "commonjs2" } },
  externalsType: "commonjs",
  externals: [
    ...reactExternals,
    ({ request }, callback) =>
      /^@puckeditor\//.test(request || "") ? callback(new Error(`The server entry must not import ${request}`)) : callback(),
  ],
  node: { __dirname: false },
  module: { rules: templateBuilderRules },
  resolve: { extensions: [".ts", ".tsx", ".js", ".mjs"] },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
  optimization: { minimize: false },
  performance: { hints: false },
};

// The Word script for the print service (see src/template-builder/docxPage.ts): one self-contained file it adds to
// the server's HTML in headless Chrome. No React and no Puck; it only reads the laid-out page.
const templateBuilderDocxPage = {
  name: "template-builder-docx-page",
  target: ["web", "es2020"],
  entry: "./src/template-builder/docxPage.ts",
  output: { path: templateBuilderOutDir, filename: "docx-page.js", iife: true },
  externals: [
    ({ request }, callback) =>
      /^(react|react-dom|@puckeditor\/)/.test(request || "") ? callback(new Error(`The Word script must not import ${request}`)) : callback(),
  ],
  module: { rules: templateBuilderRules },
  resolve: { extensions: [".ts", ".tsx", ".js", ".mjs"] },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
  optimization: keepLicenseComments(),
  performance: { hints: false },
};

// The print page a service opens in headless Chrome (see src/template-builder/printPage.tsx): one self-contained script that runs in
// Chrome with nothing else loaded, so unlike the library builds it carries its own React. React is a peer dependency
// of editor-hub and is not installed here; BUNDLED_REACT_DIR names a node_modules folder with react and react-dom 18
// to take it from, e.g. BUNDLED_REACT_DIR=../your-app/node_modules yarn build. Puck is never part of it.
// Checked only when the print page is built, so the other builds (e.g. yarn test:server) need no React.
class CheckBundledReact {
  constructor(dir) {
    this.dir = dir;
  }
  apply(compiler) {
    const check = () => {
      const version = (name) => {
        try {
          return require(require.resolve(`${name}/package.json`, { paths: this.dir ? [this.dir] : [__dirname] })).version;
        } catch {
          return null;
        }
      };
      const react = version("react");
      const reactDom = version("react-dom");
      if (!react || !reactDom)
        throw new Error("print-page.js bundles React: set BUNDLED_REACT_DIR to a node_modules folder with react and react-dom 18");
      if (react !== reactDom || !react.startsWith("18."))
        throw new Error(`print-page.js needs react and react-dom 18 at the same version; found react ${react}, react-dom ${reactDom}`);
    };
    compiler.hooks.beforeRun.tap("CheckBundledReact", check);
    compiler.hooks.watchRun.tap("CheckBundledReact", check);
  }
}

const templateBuilderPrintPage = () => {
  const reactDir = process.env.BUNDLED_REACT_DIR ? path.resolve(process.env.BUNDLED_REACT_DIR) : null;
  return {
    name: "template-builder-print-page",
    target: ["web", "es2020"],
    entry: "./src/template-builder/printPage.tsx",
    output: { path: templateBuilderOutDir, filename: "print-page.js", iife: true },
    externals: [
      ({ request }, callback) =>
        /^@puckeditor\//.test(request || "") ? callback(new Error(`The print page must not import ${request}`)) : callback(),
    ],
    module: { rules: templateBuilderRules },
    resolve: {
      extensions: [".ts", ".tsx", ".js", ".mjs"],
      modules: ["node_modules", ...(reactDir ? [reactDir] : [])],
      // server.ts reads its CSS with fs only when it is not given; the page always gives it.
      alias: { fs: false, path: false },
    },
    plugins: [
      new CheckBundledReact(reactDir),
      new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
      new webpack.DefinePlugin({ "process.env.NODE_ENV": JSON.stringify("production") }),
    ],
    optimization: keepLicenseComments(),
    performance: { hints: false },
  };
};

module.exports = [
  richText,
  templateBuilder("template-builder-esm", "index.mjs", "module", "module"),
  templateBuilder("template-builder-cjs", "index.cjs", "commonjs2", "commonjs"),
  templateBuilderCss,
  templateBuilderServer,
  templateBuilderDocxPage,
  templateBuilderPrintPage(),
];
