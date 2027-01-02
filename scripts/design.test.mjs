import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import tokens from "../ui/tokens.json" with { type: "json" };

test("screens use the shared controls, palette, typography and shape scale", () => {
  const root = new URL("../", import.meta.url);
  for (const name of readdirSync(root).filter((name) =>
    name.endsWith(".tsx"),
  )) {
    const source = readFileSync(new URL(name, root), "utf8");
    const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest);
    assert.match(source, /from "\.\/ui"/, name);
    function check(node) {
      const where = () =>
        name +
        ":" +
        (file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1);
      if (ts.isImportDeclaration(node)) {
        const module = node.moduleSpecifier.text;
        assert.ok(
          !["react-native-paper", "react-native-safe-area-context"].includes(
            module,
          ),
          where(),
        );
        const bindings = node.importClause?.namedBindings;
        if (
          module === "react-native" &&
          !node.importClause?.isTypeOnly &&
          bindings &&
          ts.isNamedImports(bindings)
        )
          for (const spec of bindings.elements)
            if (!spec.isTypeOnly)
              assert.doesNotMatch(
                (spec.propertyName ?? spec.name).text,
                /^(Modal|Pressable|TextInput|Touchable.+)$/,
                where(),
              );
      }
      if (ts.isStringLiteral(node))
        assert.doesNotMatch(node.text, /^#[a-f0-9]{3,8}$/i, where());
      if (
        ts.isPropertyAssignment(node) &&
        ["fontSize", "borderRadius"].includes(node.name.getText(file))
      )
        assert.ok(!ts.isNumericLiteral(node.initializer), where());
      ts.forEachChild(node, check);
    }
    check(file);
  }
});

test("normal text contrast meets 4.5:1 on its supported surfaces", () => {
  const { color, target } = tokens;
  assert.ok(target >= 48);
  function luminance(hex) {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((pair) => {
        const c = parseInt(pair, 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const [surface, text] of Object.entries({
    surface: ["ink", "muted", "primary", "danger", "success"],
    surfaceMuted: ["ink", "muted", "primary"],
    canvas: ["ink", "muted", "primary"],
    control: ["ink"],
    tint: ["ink", "muted", "primary"],
    dangerTint: ["danger"],
    successTint: ["success"],
    live: ["accent", "surface", "liveMuted", "liveSuccess"],
    liveCard: ["accent", "surface", "liveMuted", "liveSuccess"],
    liveControl: ["accent", "surface"],
  })) {
    for (const role of text) {
      const a = luminance(color[surface]),
        b = luminance(color[role]);
      assert.ok(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
        role + " on " + surface,
      );
    }
  }
});
