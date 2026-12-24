// Usage: npm install && node migrate.mjs /path/to/your/repo
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import * as prettier from "prettier";

const repo = path.resolve(process.argv[2] ?? "");
const here = import.meta.dirname;
const out = path.join(here, "s7-dairy");
if (!process.argv[2] || !fs.existsSync(path.join(repo, "src/routes"))) throw new Error("Pass the path to your repo");
const read = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const swap = (s, from, to, file) => {
  if (!s.includes(from)) throw new Error(`Patch anchor not found in ${file}: ${from}`);
  return s.replace(from, () => to);
};
fs.rmSync(out, { recursive: true, force: true });

// ---------- backend: your spring-backend + additions ----------
const be = path.join(out, "backend");
fs.cpSync(path.join(repo, "spring-backend"), be, { recursive: true, filter: (f) => !/(\/|\\)(target|\.env|uploads)$/.test(f) });
fs.cpSync(path.join(here, "overlay/backend"), be, { recursive: true });
const J = "src/main/java/com/dairyfarm/";
const patch = (file, pairs) => {
  const f = path.join(be, file);
  let s = read(f);
  for (const [a, b] of pairs) s = swap(s, a, b, file);
  write(f, s);
};
patch(J + "entity/RoleName.java", [["CUSTOMER", "CUSTOMER,\n    DELIVERY"]]);
patch(J + "entity/User.java", [["private boolean enabled = true;", `private boolean enabled = true;

    private String resetToken;
    private java.time.Instant resetExpires;
    public String getResetToken() { return resetToken; }
    public java.time.Instant getResetExpires() { return resetExpires; }
    public void setReset(String token, java.time.Instant expires) { resetToken = token; resetExpires = expires; }`]]);
patch(J + "entity/Product.java", [["public ProductCategory getCategory()", `@Column(columnDefinition = "TEXT")
    private String gallery;
    @Column(columnDefinition = "TEXT")
    private String specifications;
    public String getGallery() { return gallery; }
    public void setGallery(String gallery) { this.gallery = gallery; }
    public String getSpecifications() { return specifications; }
    public void setSpecifications(String specifications) { this.specifications = specifications; }

    public ProductCategory getCategory()`]]);
patch(J + "dto/ProductDto.java", [["String imageUrl) {}", "String imageUrl,\n        String gallery,\n        String specifications) {}"]]);
patch(J + "dto/ProductRequest.java", [["@Size(max = 500) String imageUrl) {}", "@Size(max = 500) String imageUrl,\n        @Size(max = 5000) String specifications) {}"]]);
patch(J + "mapper/ProductMapper.java", [
  ["product.getImageUrl());", "product.getImageUrl(),\n                product.getGallery(),\n                product.getSpecifications());"],
  ["if (request.imageUrl() != null) {", "if (request.specifications() != null) {\n            product.setSpecifications(request.specifications());\n        }\n        if (request.imageUrl() != null) {"],
]);
patch(J + "repository/OrderRepository.java", [["long countByStatus(OrderStatus status);", "long countByStatus(OrderStatus status);\n\n    List<Order> findByStatusInOrderByCreatedAtDesc(List<OrderStatus> statuses);"]]);
patch(J + "config/SecurityConfig.java", [['.requestMatchers("/api/admin/**")', `.requestMatchers("/api/auth/forgot-password", "/api/auth/reset-password", "/api/newsletter").permitAll()
                        .requestMatchers("/api/delivery/**").hasAnyRole("DELIVERY", "ADMIN")
                        .requestMatchers("/api/admin/**")`]]);
patch(J + "service/impl/AuthServiceImpl.java", [
  ["private final UserRepository userRepository;", "private final UserRepository userRepository;\n\n    @org.springframework.beans.factory.annotation.Value(\"${ADMIN_EMAILS:}\")\n    private String adminEmails;"],
  ["if (!user.isEnabled()) {\n            throw new BadRequestException(\"This account has been disabled\");", `// Only Google logins (verified email) are auto-promoted.
        if (java.util.Arrays.stream(adminEmails.split(",")).anyMatch(e -> e.trim().equalsIgnoreCase(normalised))) {
            user.getRoles().add(roleRepository.findByName(RoleName.ADMIN).orElseThrow());
            userRepository.save(user);
        }
        if (!user.isEnabled()) {
            throw new BadRequestException("This account has been disabled");`],
  ["@Transactional(readOnly = true)\n    public UserDto currentUser", "@Transactional(readOnly = true)\n    public UserDto currentUser"],
]);
patch(J + "service/impl/AuthServiceImpl.java", [["@Transactional\n    public AuthResponse loginWithGoogle", "@Transactional\n    public AuthResponse loginWithGoogle"]]);
patch(J + "service/impl/ContactServiceImpl.java", [
  ["private final ContactMapper mapper;", "private final ContactMapper mapper;\n\n    @org.springframework.beans.factory.annotation.Autowired\n    private com.dairyfarm.service.Mailer mailer;"],
  ["return mapper.toDto(repository.save(mapper.toEntity(request)));", `ContactMessageDto saved = mapper.toDto(repository.save(mapper.toEntity(request)));
        mailer.notifyOwner("New message from the contact form: " + saved.subject(),
                saved.name() + " <" + saved.email() + "> " + saved.phone() + "\\n\\n" + saved.message());
        return saved;`],
]);
// Local photo folder by default (S3 classes stay, switched off).
patch(J + "service/impl/S3FileStorageService.java", [["\n@Service\n", "\n// @Service\n"]]);
patch(J + "controller/S3ImageController.java", [["\n@RestController\n", "\n// @RestController\n"]]);
patch(J + "service/impl/LocalFileStorageService.java", [["// @org.springframework.stereotype.Service", "@org.springframework.stereotype.Service"]]);
patch(J + "config/WebConfig.java", [["// @Configuration", "@org.springframework.context.annotation.Configuration"]]);
patch("pom.xml", [["<!-- AWS S3:", "<dependency>\n      <groupId>org.springframework.boot</groupId>\n      <artifactId>spring-boot-starter-mail</artifactId>\n    </dependency>\n    <!-- AWS S3:"]]);
patch(J + "config/DataSeeder.java", [
  ["Role customer = role(RoleName.CUSTOMER);", "Role customer = role(RoleName.CUSTOMER);\n        role(RoleName.DELIVERY);"],
  ["seedCatalogue();\n            log", "seedFromJson();\n            log"],
  ["private ProductCategory category(String name", `private void seedFromJson() {
        try (var in = getClass().getResourceAsStream("/seed.json")) {
            var json = new com.fasterxml.jackson.databind.ObjectMapper();
            var root = json.readTree(in);
            var byKey = new java.util.HashMap<String, ProductCategory>();
            for (var c : root.get("categories")) {
                byKey.put(c.get(0).asText(), category(c.get(1).asText(), c.get(2).asText(), c.get(3).asInt()));
            }
            for (var p : root.get("products")) {
                Product x = new Product();
                x.setCategory(byKey.get(p.get(0).asText()));
                x.setName(p.get(1).asText());
                x.setDescription(p.get(2).asText());
                x.setDetails(p.get(3).asText());
                x.setPrice(new BigDecimal(p.get(4).asText()));
                x.setUnit(p.get(5).asText());
                x.setStockQuantity(p.get(6).asInt());
                x.setAvailable(p.get(7).asBoolean());
                x.setFeatured(p.get(8).asBoolean());
                x.setImageUrl(p.get(9).asText());
                x.setGallery(json.writeValueAsString(p.get(10)));
                x.setSpecifications(p.get(11).asText());
                productRepository.save(x);
            }
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Could not load seed.json", e);
        }
    }

    private ProductCategory category(String name`],
]);
patch("docker-compose.yml", [
  ["# UPLOAD_DIR: /app/uploads\n    # volumes:\n    #   - uploads:/app/uploads", "UPLOAD_DIR: /app/uploads\n    volumes:\n      - uploads:/app/uploads"],
  ["# uploads:", "uploads:"],
]);
fs.appendFileSync(path.join(be, ".env.example"), `
# Google SSO (required for the Google button)
SPRING_PROFILES_ACTIVE=google
# Google accounts that become ADMIN on sign-in, comma-separated
ADMIN_EMAILS=
# Optional email (password reset, contact alerts). Blank = written to the server log.
OWNER_EMAIL=
SPRING_MAIL_HOST=
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=
SPRING_MAIL_PASSWORD=
SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true
`);

// ---------- seed data from your SQL migration ----------
const sql = read(path.join(repo, "drizzle/migrations/0000_migration.sql"));
function tuples(text) {
  const rows = [];
  let row, i = 0;
  const str = () => {
    let v = "";
    for (i++; ; i++) {
      if (text[i] === "'") { if (text[i + 1] === "'") i++; else break; }
      v += text[i];
    }
    i++;
    return v;
  };
  while (i < text.length) {
    const c = text[i];
    if (c === "(") { row = []; i++; }
    else if (c === ")") { rows.push(row); row = null; i++; }
    else if (c === ";" && !row) break;
    else if (!row || /[\s,]/.test(c)) i++;
    else if (c === "'") row.push(str());
    else if (text.startsWith("array[", i)) {
      const a = [];
      for (i += 6; text[i] !== "]"; ) if (text[i] === "'") a.push(str()); else i++;
      i++;
      row.push(a);
    } else {
      const m = /^[^,)]+/.exec(text.slice(i))[0];
      row.push(m === "true" ? true : m === "false" ? false : Number(m));
      i += m.length;
    }
  }
  return rows;
}
const after = (marker) => sql.slice(sql.indexOf("values", sql.indexOf(marker)) + 6);
const seed = {
  categories: tuples(after("insert into public.categories (id")),
  products: tuples(after("insert into public.products (category_id")).map((p) => { if (p[10] === "{}") p[10] = []; return p; }),
};
write(path.join(be, "src/main/resources/seed.json"), JSON.stringify(seed, null, 1));

// ---------- frontend: your src, types stripped ----------
const fe = path.join(out, "frontend");
const src = path.join(repo, "src");
const overlay = path.join(here, "overlay/frontend");
fs.cpSync(overlay, fe, { recursive: true });
fs.cpSync(path.join(repo, "public"), path.join(fe, "public"), { recursive: true });
write(path.join(fe, "src/styles.css"), read(path.join(src, "styles.css")));

const srcPatches = {
  "routes/products.$id.tsx": [["const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;", "const UUID = /^\\d+$/;"]],
  "lib/site.ts": [['chatApiUrl: "http://localhost:8081",', 'chatApiUrl: import.meta.env.VITE_API_URL || "http://localhost:8081",']],
  "components/layout/Navbar.tsx": [["{isAdmin ? (", `{user.roles?.includes("DELIVERY") ? (
                  <DropdownMenuItem asChild>
                    <Link to="/delivery">
                      <Package aria-hidden="true" /> Deliveries
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                {isAdmin ? (`]],
  "routes/_authenticated/admin/customers.tsx": [["{open.id !== userId ? (", `<Button
                  variant="outline"
                  size="sm"
                  className="mt-3 mr-2"
                  onClick={async () => {
                    const has = open.roles.includes("DELIVERY");
                    const { error } = has
                      ? await supabase.from("user_roles").delete().eq("user_id", open.id).eq("role", "delivery")
                      : await supabase.from("user_roles").insert({ user_id: open.id, role: "delivery" });
                    if (error) return toast.error("We couldn't change this account.");
                    await queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
                    toast.success(has ? "Delivery role removed." : "Delivery role granted.");
                  }}
                >
                  {open.roles.includes("DELIVERY") ? "Remove delivery role" : "Make delivery partner"}
                </Button>
                {open.id !== userId ? (`],
    ['.select("id, email, full_name, phone, address_line, city, state, postal_code, created_at")', '.select("*")']],
};

const done = new Set();
async function convert(rel) {
  if (done.has(rel)) return;
  done.add(rel);
  if (fs.existsSync(path.join(overlay, "src", rel.replace(/\.tsx?$/, (e) => (e === ".tsx" ? ".jsx" : ".js"))))) return;
  const file = path.join(src, rel);
  if (rel.endsWith(".json")) return write(path.join(fe, "src", rel), read(file));
  let code = read(file);
  for (const [a, b] of srcPatches[rel] ?? []) code = swap(code, a, b, rel);
  let js = ts.transpileModule(code, { fileName: rel, compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText;
  const target = rel.replace(/\.tsx?$/, (e) => (e === ".tsx" ? ".jsx" : ".js"));
  js = await prettier.format(js, { parser: "babel", printWidth: 100 });
  write(path.join(fe, "src", target), js);
  for (const m of js.matchAll(/from\s+"((?:@\/|\.)[^"]+)"/g)) {
    const base = m[1].startsWith("@/") ? m[1].slice(2) : path.posix.join(path.posix.dirname(rel), m[1]);
    const hit = ["", ".tsx", ".ts"].map((e) => base + e).find((p) => fs.existsSync(path.join(src, p)) && fs.statSync(path.join(src, p)).isFile());
    if (hit) await convert(hit);
  }
}
const app = read(path.join(overlay, "src/App.jsx"));
for (const m of app.matchAll(/from "(?:\.\/|@\/)([^"]+)"/g)) {
  const hit = [".tsx", ".ts"].map((e) => m[1] + e).find((p) => fs.existsSync(path.join(src, p)));
  if (hit) await convert(hit);
}
await convert("lib/catalog.ts");

// ---------- photos (served by Lovable today; save local copies) ----------
const urls = new Set(JSON.stringify(seed).match(/\/__l5e\/[^"\\]+/g));
for (const f of fs.readdirSync(path.join(src, "assets"))) urls.add(JSON.parse(read(path.join(src, "assets", f))).url);
const site = process.env.ASSET_SITE ?? "https://open-access-garden.lovable.app";
let failed = 0;
for (const u of urls) {
  try {
    const r = await fetch(site + u);
    if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) throw new Error();
    write(path.join(fe, "public", u), Buffer.from(await r.arrayBuffer()));
  } catch { failed++; }
}
if (failed) console.warn(`WARNING: ${failed} photos not downloaded. Re-run with ASSET_SITE=<live site URL>.`);
console.log("Done:", out);
