const path = require("path");
const MinimizerPlugin = require("minimizer-webpack-plugin");

const babel = {
  loader: "babel-loader",
  options: { presets: ["@babel/preset-env", "@babel/preset-react"] },
};

module.exports = {
  mode: "production",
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
      // Some ESM packages import without file extensions; webpack 5 would otherwise require them.
      { test: /\.m?js$/, resolve: { fullySpecified: false } },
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
  resolve: { extensions: [".js", ".jsx", ".ts"] },
  optimization: {
    minimizer: [
      // Keep third-party license comments inside the bundle, as webpack 4 did, so apps that bundle
      // editor-hub carry them into their own builds instead of losing a separate LICENSE.txt file.
      new MinimizerPlugin({
        minify: MinimizerPlugin.terserMinify,
        minimizerOptions: { compress: { passes: 2 } },
        extractComments: false,
      }),
    ],
  },
  performance: { hints: false },
};
