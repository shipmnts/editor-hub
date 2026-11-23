// `yarn playground`: the template builder on a local page with neutral sample data (playground/main.tsx).
// React is a peer dependency (an app provides it; a copy inside editor-hub would break hooks once it is yarn-linked
// into that app), so point PLAYGROUND_REACT_DIR at a node_modules folder that has react and react-dom 18, e.g.
//   PLAYGROUND_REACT_DIR=../mono-operations/node_modules yarn playground
const path = require("path");

const reactDir = process.env.PLAYGROUND_REACT_DIR ? path.resolve(process.env.PLAYGROUND_REACT_DIR) : null;
if (!reactDir) console.warn("PLAYGROUND_REACT_DIR is not set: React must then be resolvable from editor-hub itself.");

module.exports = {
  name: "playground",
  mode: "development",
  target: ["web", "es2020"],
  entry: "./playground/main.tsx",
  output: { path: path.resolve(__dirname, "playground/.out"), filename: "playground.js", publicPath: "/" },
  devtool: "eval-cheap-module-source-map",
  devServer: { static: path.resolve(__dirname, "playground"), host: "127.0.0.1", port: 3399, open: false, hot: false },
  module: {
    rules: [
      { test: /\.m?js$/, resolve: { fullySpecified: false } },
      { test: /[\\/]@puckeditor[\\/]core[\\/]dist[\\/].*\.m?js$/, use: path.resolve(__dirname, "webpack/strip-remote-font-loader.js") },
      { test: /\.(ts|tsx)$/, exclude: /node_modules/, use: { loader: "ts-loader", options: { transpileOnly: true, configFile: "tsconfig.template-builder.json", compilerOptions: { rootDir: "." } } } },
      { test: /\.css$/, use: ["style-loader", "css-loader"] },
    ],
  },
  resolve: { extensions: [".ts", ".tsx", ".js", ".mjs"], modules: ["node_modules", ...(reactDir ? [reactDir] : [])] },
  performance: { hints: false },
};
