declare module "*.css";
declare module "*.css?inline" {
  const css: string;
  export default css;
}
declare const __BUILD__: string;
declare const __VARIANT__: string;
