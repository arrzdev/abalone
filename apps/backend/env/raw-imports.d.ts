//a file imported as text (`import text from "./file?raw"`), which the test
//runner's Vite transform supports
declare module "*?raw" {
  const content: string
  export default content
}
