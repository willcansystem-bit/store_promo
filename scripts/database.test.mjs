import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Migrações históricas e isolamento no PostgreSQL", async (context) => {
  const database = new PGlite();
  const first = "11111111-1111-4111-8111-111111111111";
  const second = "22222222-2222-4222-8222-222222222222";
  const admin = "33333333-3333-4333-8333-333333333333";
  const editor = "44444444-4444-4444-8444-444444444444";
  async function identity(id, role = "authenticated") {
    await database.exec("reset role");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? ""]);
    await database.exec(`set role ${role}`);
  }
  const scalar = async (query, params = []) => (await database.query(query, params)).rows[0].value;
  try {
    await database.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create schema storage;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), banned_until timestamptz, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
      grant usage on schema auth,storage,public to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;
      create table storage.buckets (id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects (id uuid primary key default gen_random_uuid(),bucket_id text,name text);
      alter table storage.objects enable row level security;
      grant select,insert,delete on storage.objects to authenticated;
      grant select on storage.objects to anon;
      create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
    `);
    await database.exec(
      await readFile(new URL("../drizzle/migrations/0000_migration.sql", import.meta.url), "utf8"),
    );
    await database.exec(
      await readFile(
        new URL("../supabase/migrations/202611060001_giro_community.sql", import.meta.url),
        "utf8",
      ),
    );
    for (const id of [first, second, admin, editor])
      await database.query(
        "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
        [id, `${id.slice(0, 2)}@example.test`],
      );
    await database.query(
      "insert into public.user_roles(user_id,role) values($1,'admin'),($2,'editor')",
      [admin, editor],
    );
    const health = await scalar("select id as value from public.channels where slug='saude'");
    const politics = await scalar("select id as value from public.channels where slug='politica'");
    const post = await scalar("select id as value from public.posts where channel_id=$1 limit 1", [
      health,
    ]);
    let root;
    let reply;
    let conversation;
    await context.test(
      "seguir e deixar de seguir mantém relações únicas e contagens reais",
      async () => {
        await identity(first);
        await database.query(
          "insert into public.channel_follows(user_id,channel_id) values($1,$2),($1,$3)",
          [first, health, politics],
        );
        assert.equal(await scalar("select count(*)::int as value from public.channel_follows"), 2);
        await assert.rejects(
          database.query("insert into public.channel_follows(user_id,channel_id) values($1,$2)", [
            first,
            health,
          ]),
        );
        await database.query("delete from public.channel_follows where channel_id=$1", [politics]);
        assert.equal(
          await scalar("select followers_count as value from public.channels where id=$1", [
            health,
          ]),
          1,
        );
        assert.equal(
          await scalar("select followers_count as value from public.channels where id=$1", [
            politics,
          ]),
          0,
        );
        await identity(second);
        assert.equal(await scalar("select count(*)::int as value from public.channel_follows"), 0);
        await assert.rejects(
          database.query("insert into public.channel_follows(user_id,channel_id) values($1,$2)", [
            first,
            politics,
          ]),
        );
      },
    );
    await context.test("leitores não criam canais nem publicações", async () => {
      await identity(first);
      await assert.rejects(
        database.exec(
          "insert into public.channels(slug,name,description) values('fake','Fake','Fake')",
        ),
      );
      await assert.rejects(
        database.query(
          "insert into public.posts(slug,title,summary,channel_id) values('fake','Fake','Fake',$1)",
          [health],
        ),
      );
    });
    await context.test(
      "comentários e respostas são compartilhados com leitores e visitantes",
      async () => {
        await identity(first);
        root = await scalar(
          "insert into public.comments(post_id,user_id,body) values($1,$2,'Primeiro comentário') returning id as value",
          [post, first],
        );
        reply = await scalar(
          "insert into public.comments(post_id,user_id,body,parent_id) values($1,$2,'Resposta pública',$3) returning id as value",
          [post, first, root],
        );
        await identity(second);
        const comments = await scalar("select public.giro_comments($1) as value", [post]);
        assert.equal(comments.length, 2);
        assert.equal(comments[1].parent_id, root);
        await identity(null, "anon");
        assert.equal((await scalar("select public.giro_comments($1) as value", [post])).length, 2);
        await assert.rejects(
          database.query(
            "insert into public.comments(post_id,user_id,body) values($1,$2,'Anônimo')",
            [post, first],
          ),
        );
      },
    );
    await context.test(
      "dados de cadastro permanecem privados e avatar exige propriedade",
      async () => {
        await identity(null, "anon");
        await assert.rejects(database.exec("select interests,city from public.profiles"));
        await identity(first);
        assert.equal(await scalar("select count(*)::int as value from public.profiles"), 1);
        await database.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [
          `${first}/photo.webp`,
        ]);
        await database.query("select public.giro_avatar($1)", [`${first}/photo.webp`]);
        const own = await scalar("select public.giro_profile() as value");
        assert.equal(own.avatar_url, `${first}/photo.webp`);
        assert.equal(own.show_location, false);
        await database.query("select public.giro_save_profile($1)", [
          {
            display_name: "Leitor Um",
            username: "leitor_um",
            city: "Recife",
            state: "PE",
            interests: ["Saúde"],
            show_location: false,
          },
        ]);
        await identity(second);
        await assert.rejects(
          database.query("select public.giro_avatar($1)", [`${first}/photo.webp`]),
        );
        await identity(null, "anon");
        const publicProfile = await scalar(
          "select public.giro_public_profile('leitor_um') as value",
        );
        assert.equal(publicProfile.city, null);
        assert.equal("interests" in publicProfile, false);
        assert.equal("email" in publicProfile, false);
        const comments = await scalar("select public.giro_comments($1) as value", [post]);
        assert.equal(comments[0].avatar_url, `${first}/photo.webp`);
        assert.equal("interests" in comments[0], false);
        await identity(first);
        await database.query("select public.giro_save_profile($1)", [
          {
            display_name: "Leitor Um",
            username: "leitor_um",
            city: "Recife",
            state: "PE",
            interests: ["Saúde"],
            show_location: true,
          },
        ]);
        assert.equal(
          (await scalar("select public.giro_public_profile('leitor_um') as value")).city,
          "Recife",
        );
        await database.exec("select public.giro_avatar(null)");
        assert.equal((await scalar("select public.giro_profile() as value")).avatar_url, null);
      },
    );
    await context.test("somente autor edita e exclui seus comentários", async () => {
      await identity(second);
      assert.equal(
        (
          await database.query(
            "update public.comments set body='Invadido' where id=$1 returning id",
            [root],
          )
        ).rows.length,
        0,
      );
      assert.equal(
        (await database.query("delete from public.comments where id=$1 returning id", [root])).rows
          .length,
        0,
      );
      await identity(first);
      await database.query("update public.comments set body='Editado pelo autor' where id=$1", [
        root,
      ]);
      assert.equal(
        await scalar("select is_edited as value from public.comments where id=$1", [root]),
        true,
      );
      await database.query("delete from public.comments where id=$1", [reply]);
    });
    await context.test(
      "conversas privadas não admitem outro leitor e leitura corresponde ao evento",
      async () => {
        await identity(first);
        conversation = await scalar("select public.giro_send('Olá, equipe','Suporte') as value");
        assert.equal(
          (await scalar("select public.giro_thread($1) as value", [conversation]))[0].read_at,
          null,
        );
        await identity(second);
        assert.equal(await scalar("select count(*)::int as value from public.team_messages"), 0);
        await assert.rejects(database.query("select public.giro_thread($1)", [conversation]));
        await assert.rejects(
          database.query("select public.giro_send('Invadido','Outro',$1)", [conversation]),
        );
        await identity(editor);
        assert.equal(await scalar("select public.giro_unread()::int as value"), 1);
        assert.ok(
          (await scalar("select public.giro_thread($1) as value", [conversation]))[0].read_at,
        );
        await database.query("select public.giro_send('Resposta da equipe','Suporte',$1)", [
          conversation,
        ]);
        await identity(first);
        assert.equal(await scalar("select public.giro_unread()::int as value"), 1);
        const thread = await scalar("select public.giro_thread($1) as value", [conversation]);
        assert.equal(thread.length, 2);
        assert.ok(thread[0].read_at);
        assert.equal(await scalar("select public.giro_unread()::int as value"), 0);
      },
    );
    await context.test(
      "métricas e lista de dados pessoais exigem administrador no backend",
      async () => {
        for (const id of [first, second, editor]) {
          await identity(id);
          await assert.rejects(
            database.exec("select public.giro_metrics(current_date-30,current_date)"),
          );
          await assert.rejects(database.exec("select public.giro_users()"));
        }
        await identity(admin);
        const metrics = await scalar(
          "select public.giro_metrics(current_date-30,current_date) as value",
        );
        assert.equal(metrics.total, 4);
        assert.equal(metrics.followers.find((channel) => channel.id === health).followers, 1);
        assert.equal(metrics.followers.find((channel) => channel.id === politics).growth, 0);
        assert.equal((await scalar("select public.giro_users() as value")).length, 4);
      },
    );
    await context.test("moderação retira comentário e respostas do acesso público", async () => {
      await identity(first);
      await database.query(
        "insert into public.comments(post_id,user_id,body,parent_id) values($1,$2,'Resposta a remover junto',$3)",
        [post, first, root],
      );
      await identity(second);
      await database.query("select public.giro_report($1,'Revisar comentário')", [root]);
      await assert.rejects(database.exec("select public.giro_reports()"));
      await identity(editor);
      const reports = await scalar("select public.giro_reports() as value");
      await database.query("select public.giro_moderate($1,true)", [reports[0].id]);
      await identity(null, "anon");
      assert.equal((await scalar("select public.giro_comments($1) as value", [post])).length, 0);
      assert.equal(
        await scalar("select count(*)::int as value from public.comments where id=$1", [root]),
        0,
      );
    });
    await context.test("paginação permite consultar além de 30 comentários", async () => {
      await identity(first);
      await database.query(
        "insert into public.comments(post_id,user_id,body) select $1,$2,'Comentário '||number from generate_series(1,35) number",
        [post, first],
      );
      await identity(null, "anon");
      const page = await scalar("select public.giro_comments($1,0) as value", [post]);
      const next = await scalar("select public.giro_comments($1,30) as value", [post]);
      assert.equal(page.length, 30);
      assert.equal(next.length, 5);
      assert.equal(new Set([...page, ...next].map((comment) => comment.id)).size, 35);
    });
    await context.test(
      "regra de visitante limita globalmente às cinco notícias mais recentes",
      async () => {
        await identity(null, "service_role");
        const expected = (
          await database.query(
            "select post.id from public.posts post join public.channels channel on channel.id=post.channel_id where post.status='published' and channel.status='active' order by post.published_at desc,post.id desc limit 5",
          )
        ).rows.map((row) => row.id);
        const older = (
          await database.query(
            "select post.id from public.posts post join public.channels channel on channel.id=post.channel_id where post.status='published' and channel.status='active' order by post.published_at desc,post.id desc offset 5 limit 1",
          )
        ).rows[0].id;
        await database.exec("reset role");
        await database.exec(
          await readFile(
            new URL("../supabase/migrations/202611060002_guest_news_limit.sql", import.meta.url),
            "utf8",
          ),
        );
        await identity(null, "anon");
        const visible = (
          await database.query(
            "select id from public.posts order by published_at desc,id desc limit 500",
          )
        ).rows.map((row) => row.id);
        assert.deepEqual(visible, expected);
        await assert.rejects(database.exec("select body,recipe,sources from public.posts"));
        assert.equal(
          await scalar("select count(*)::int as value from public.posts where id=$1", [older]),
          0,
        );
        assert.equal(
          (
            await database.query(
              "select id from public.posts order by published_at desc,id desc offset 5",
            )
          ).rows.length,
          0,
        );
        const channelVisible = (
          await database.query("select id from public.posts where channel_id=$1", [health])
        ).rows.map((row) => row.id);
        assert.ok(channelVisible.every((id) => expected.includes(id)));
      },
    );
    await context.test(
      "visitantes não consultam comentários ou perfis; leitores mantêm acesso completo",
      async () => {
        await identity(null, "anon");
        await assert.rejects(database.query("select public.giro_comments($1)", [post]));
        await assert.rejects(database.exec("select public.giro_public_profile('leitor_um')"));
        assert.equal(await scalar("select count(*)::int as value from public.comments"), 0);
        await assert.rejects(database.exec("select public.giro_inbox()"));
        await identity(first);
        assert.ok((await scalar("select count(*)::int as value from public.posts")) > 5);
        assert.equal((await scalar("select public.giro_comments($1) as value", [post])).length, 30);
        assert.equal(
          (await scalar("select public.giro_comments($1,30) as value", [post])).length,
          5,
        );
      },
    );
    await context.test(
      "novas publicações atualizam o conjunto público com desempate estável",
      async () => {
        await database.exec("reset role");
        await database.query(
          "insert into public.posts(id,slug,channel_id,title,summary,published_at) select ('50000000-0000-4000-8000-'||lpad(number::text,12,'0'))::uuid,'tie-'||number,$1,'Empate '||number,'Prévia',date_trunc('second',now()) from generate_series(1,6) number",
          [health],
        );
        await database.query(
          "insert into public.posts(slug,channel_id,title,summary,status,published_at) values('draft-guest',$1,'Rascunho','Privado','draft',now()+interval '1 day')",
          [health],
        );
        await identity(null, "anon");
        const rows = (
          await database.query("select slug from public.posts order by published_at desc,id desc")
        ).rows;
        assert.deepEqual(
          rows.map((row) => row.slug),
          ["tie-6", "tie-5", "tie-4", "tie-3", "tie-2"],
        );
        assert.equal(
          (await database.query("select id from public.posts where slug='tie-1'")).rows.length,
          0,
        );
        await database.exec("reset role");
        await database.query("update public.channels set status='hidden' where id=$1", [health]);
        await identity(null, "anon");
        assert.equal(
          await scalar("select count(*)::int as value from public.posts where channel_id=$1", [
            health,
          ]),
          0,
        );
        assert.equal(await scalar("select count(*)::int as value from public.posts"), 5);
      },
    );
    await context.test(
      "publicação exige administrador e tags; o feed ranqueia e pagina pelas preferências privadas",
      async () => {
        await database.exec("reset role");
        const migration = await readFile(
          new URL("../supabase/migrations/202612010001_giro_topic_feed.sql", import.meta.url),
          "utf8",
        );
        await database.exec(migration);
        await database.exec(migration);
        await database.query("update public.channels set status='active' where id=$1", [health]);
        const ids = [
          "60000000-0000-4000-8000-000000000001",
          "60000000-0000-4000-8000-000000000002",
          "60000000-0000-4000-8000-000000000003",
        ];
        const publish = (id, channel, tags) =>
          scalar(
            "select public.giro_publish_post($1,$2,'Notícia nova','Uma prévia','Texto completo',$3) as value",
            [id, channel, tags],
          );
        const timeline = () => scalar("select public.giro_personal_feed(30) as value");
        await identity(first);
        await assert.rejects(publish(ids[0], politics, ["assunto novo"]), /Apenas administradores/);
        await identity(editor);
        await assert.rejects(publish(ids[0], politics, ["assunto novo"]), /Apenas administradores/);
        await identity(admin);
        await assert.rejects(publish(ids[0], politics, [" ", "#"]), /tags válidas/);
        const slug = await publish(ids[0], politics, [
          "# Prevenção especial",
          "Prevencao especial",
          "Tema extra",
        ]);
        assert.equal(slug, await publish(ids[0], politics, ["tag diferente"]));
        await publish(ids[1], politics, ["Prevencao especial"]);
        await publish(ids[2], health, ["Tema diferente"]);
        await database.exec("reset role");
        await assert.rejects(
          database.query(
            "insert into public.posts(slug,channel_id,title,summary) values('sem-tags',$1,'Título','Resumo')",
            [health],
          ),
          /tags válidas/,
        );
        await database.query("update public.posts set likes_count = 1 where slug='tie-1'");
        await database.query(
          "update public.posts set published_at = now() - interval '2 days' where id=$1",
          [ids[0]],
        );
        await identity(first);
        await scalar("select public.giro_save_profile($1::jsonb) as value", [
          { username: "leitor_um", interests: ["  PREVENÇÃO   ESPECIAL ", "Tema extra"] },
        ]);
        const tags = await scalar("select public.giro_topic_tags() as value");
        assert.equal(tags.filter((tag) => /^preven[cç][aã]o especial$/i.test(tag)).length, 1);
        const ranked = await timeline();
        assert.deepEqual(
          ranked.slice(0, 2).map(({ id, match_count }) => [id, match_count]),
          [
            [ids[0], 2],
            [ids[1], 1],
          ],
        );
        assert.equal(ranked[0].is_demo, false);
        assert.ok(ranked.some(({ id, match_count }) => id === ids[2] && match_count === 0));
        assert.ok(!ranked.some(({ slug }) => slug === "draft-guest"));
        const firstPage = await scalar("select public.giro_personal_feed(1) as value");
        const [tail] = firstPage;
        const nextPage = await scalar("select public.giro_personal_feed(30,$1,$2,$3) as value", [
          tail.match_count,
          tail.published_at,
          tail.id,
        ]);
        assert.deepEqual(
          nextPage.map(({ id }) => id),
          ranked.slice(1).map(({ id }) => id),
        );
        await identity(second);
        assert.ok(!(await timeline()).some(({ id }) => id === ids[0] || id === ids[1]));
        await identity(null, "anon");
        await assert.rejects(timeline(), /permission denied/);
        await assert.rejects(database.exec("select public.giro_topic_tags()"), /permission denied/);
      },
    );
    await context.test(
      "ocorrências mantêm mídia privada até revisão e isolam responsáveis por canal",
      async () => {
        await database.exec("reset role");
        const migration = await readFile(
          new URL("../supabase/migrations/202612010002_giro_occurrences.sql", import.meta.url),
          "utf8",
        );
        await database.exec(migration);
        await database.exec(migration);
        const readMigration = await readFile(
          new URL("../supabase/migrations/202612020001_giro_occurrence_reads.sql", import.meta.url),
          "utf8",
        );
        await database.exec(readMigration);
        await database.exec(readMigration);
        const noteMigration = await readFile(
          new URL("../supabase/migrations/202612020002_giro_occurrence_notes.sql", import.meta.url),
          "utf8",
        );
        await database.exec(noteMigration);
        await database.exec(noteMigration);
        await database.query(
          "update public.profiles set display_name = 'Autor da ocorrência' where id = $1",
          [second],
        );
        const [report, refused] = [
          "70000000-0000-4000-8000-000000000001",
          "70000000-0000-4000-8000-000000000002",
        ];
        const start = (id, mime = "video/mp4", channel = health) =>
          scalar(
            "select public.giro_start_occurrence($1,$2,'Título enviado','Relato enviado',$3) as value",
            [id, channel, mime],
          );
        const finish = (id) => scalar("select public.giro_finish_occurrence($1) as value", [id]);
        const addMedia = (path) =>
          database.query(
            "insert into storage.objects(bucket_id,name) values('giro-occurrences',$1)",
            [path],
          );
        const mediaVisible = (path) =>
          scalar(
            "select count(*)::int as value from storage.objects where bucket_id='giro-occurrences' and name=$1",
            [path],
          );
        const queue = () => scalar("select public.giro_occurrence_queue() as value");
        const own = () => scalar("select public.giro_my_occurrences() as value");
        const reviewList = (reviewed = false) =>
          scalar("select public.giro_occurrence_review_list(0,$1) as value", [reviewed]);
        const sendNote = (id, body) =>
          scalar("select public.giro_send_occurrence_note($1,$2) as value", [id, body]);
        const summary = () => scalar("select public.giro_occurrence_summary() as value");
        const markRead = (id) =>
          scalar("select public.giro_mark_occurrence_read($1) as value", [id]);
        const publish = (id, channel, tags) =>
          scalar(
            "select public.giro_review_occurrence($1,true,$2,'Correção','Resumo revisto','Matéria revisada',$3,false) as value",
            [id, channel, tags],
          );

        await identity(null, "anon");
        await assert.rejects(start(report), /permission denied/);
        await assert.rejects(markRead(report), /permission denied/);
        await assert.rejects(own(), /permission denied/);
        await identity(second);
        await assert.rejects(start(report, "text/html"), /foto ou um vídeo/);
        await assert.rejects(addMedia("sem-reserva.mp4"), /row-level security/);
        const media = await start(report);
        assert.equal(media, report + ".mp4");
        await assert.rejects(finish(report), /antes de concluir/);
        await addMedia(media);
        assert.equal(await finish(report), true);
        assert.equal(await finish(report), true);
        assert.deepEqual(await queue(), []);
        assert.equal((await summary()).unread, 0);
        assert.deepEqual(await reviewList(), []);
        assert.equal((await own())[0].id, report);
        await assert.rejects(sendNote(report, "Minha própria resposta"), /indisponível/);
        await assert.rejects(markRead(report), /indisponível/);
        assert.equal(await start(report), media);
        const refusedMedia = await start(refused, "image/png", politics);
        await addMedia(refusedMedia);
        await finish(refused);
        await assert.rejects(publish(report, health, ["trânsito"]), /indisponível/);
        await assert.rejects(
          scalar("select public.giro_set_occurrence_reviewer($1,'leitor_um') as value", [health]),
          /Acesso negado/,
        );

        await identity(null, "anon");
        assert.equal(await mediaVisible(media), 0);
        await identity(first);
        assert.equal(await mediaVisible(media), 0);
        await identity(admin);
        assert.equal((await queue()).length, 2);
        assert.equal((await summary()).unread, 2);
        await markRead(report);
        await markRead(report);
        assert.equal((await summary()).unread, 1);
        assert.equal((await summary()).pending, 2);
        assert.equal((await queue()).find(({ id }) => id === report).unread, false);
        await scalar("select public.giro_set_occurrence_reviewer($1,'leitor_um') as value", [
          health,
        ]);

        await identity(first);
        assert.deepEqual(
          (await queue()).map((item) => item.id),
          [report],
        );
        assert.equal((await summary()).pending, 1);
        assert.equal((await summary()).unread, 1);
        assert.equal((await queue())[0].unread, true);
        assert.equal((await reviewList())[0].sender_name, "Autor da ocorrência");
        assert.deepEqual(await own(), []);
        await assert.rejects(sendNote(refused, "Fora do canal"), /indisponível/);
        await assert.rejects(sendNote(report, " "), /caracteres/);
        await assert.rejects(markRead(refused), /indisponível/);
        await markRead(report);
        assert.equal((await summary()).unread, 0);
        assert.equal((await summary()).pending, 1);
        assert.equal(await mediaVisible(media), 1);
        assert.equal(await mediaVisible(refusedMedia), 0);
        await assert.rejects(publish(report, politics, ["trânsito"]), /permissão para publicar/);
        await assert.rejects(publish(report, health, []), /tags/);

        await identity(admin);
        await scalar("select public.giro_set_occurrence_reviewer($1,'leitor_um') as value", [
          politics,
        ]);
        await identity(first);
        const slug = await publish(report, politics, ["trânsito"]);
        assert.equal(await publish(report, politics, ["trânsito"]), slug);
        const published = await scalar(
          "select to_jsonb(p) as value from public.posts p where id=$1",
          [report],
        );
        assert.equal(published.title, "Correção");
        assert.equal(published.channel_id, politics);
        assert.equal(published.image_key, "ocorrencia:" + media);
        assert.equal(published.is_urgent, false);
        await scalar("select public.giro_review_occurrence($1,false) as value", [refused]);
        await assert.rejects(publish(refused, politics, ["trânsito"]), /já foi avaliada/);
        assert.equal((await reviewList(true)).find(({ id }) => id === report).status, "published");
        await sendNote(report, "Obrigado pelo relato.");
        await sendNote(report, "Obrigado pelo relato.");
        await assert.rejects(sendNote(report, "Outra nota"), /já recebeu/);
        await identity(second);
        assert.equal((await own()).find(({ id }) => id === report).note, "Obrigado pelo relato.");
        assert.equal((await own()).find(({ id }) => id === refused).note, null);
        await identity(first);
        assert.deepEqual(await queue(), []);
        assert.equal((await summary()).unread, 0);
        await identity(null, "anon");
        assert.equal(await mediaVisible(media), 1);
        assert.equal(await mediaVisible(refusedMedia), 0);
        await identity(admin);
        await scalar("select public.giro_set_occurrence_reviewer($1,null,$2) as value", [
          politics,
          first,
        ]);
        await identity(first);
        assert.equal(await mediaVisible(refusedMedia), 0);
      },
    );
    await context.test(
      "visão de métricas conta usuários únicos, tendência e saúde editorial sem amostras",
      async () => {
        await database.exec("reset role");
        const migration = await readFile(
          new URL("../supabase/migrations/202612020003_giro_metrics_overview.sql", import.meta.url),
          "utf8",
        );
        await database.exec(migration);
        await database.exec(migration);
        const [publishedId, pendingId] = [
          "70000000-0000-4000-8000-000000000001",
          "70000000-0000-4000-8000-000000000002",
        ];
        await database.query(
          "insert into public.daily_activity(user_id,day) values ($1,'2025-01-17'),($1,'2025-01-20'),($1,'2025-01-22'),($2,'2025-01-21'),($3,'2025-01-18') on conflict do nothing",
          [first, second, admin],
        );
        await database.query("update auth.users set created_at='2025-01-21 13:00+00' where id=$1", [
          second,
        ]);
        await database.query(
          "update public.posts set published_at='2025-01-21 12:00+00' where id in ($1,$2)",
          [publishedId, post],
        );
        await database.query(
          "insert into public.post_likes(post_id,user_id,created_at) values ($1,$2,'2025-01-21 15:00+00'),($3,$2,'2025-01-21 15:00+00') on conflict do nothing",
          [publishedId, second, post],
        );
        await database.query(
          "update public.giro_occurrences set submitted_at='2025-01-20 12:00+00', reviewed_at='2025-01-21 12:00+00' where id=$1",
          [publishedId],
        );
        await database.query(
          "update public.giro_occurrences set status='pending', submitted_at='2024-12-25 12:00+00', reviewed_at=null where id=$1",
          [pendingId],
        );
        const metrics = (channel = null) =>
          scalar("select public.giro_metrics_overview('2025-01-20','2025-01-22',$1) as value", [
            channel,
          ]);
        await identity(null, "anon");
        await assert.rejects(metrics(), /permission denied/);
        await identity(first);
        await assert.rejects(metrics(), /Acesso negado/);
        await identity(admin);
        const result = await metrics();
        assert.equal(result.active, 2);
        assert.equal(result.returning, 1);
        assert.equal(result.previous_active, 2);
        assert.equal(result.published, 1);
        assert.deepEqual(
          result.trend.map(({ active, signups }) => [active, signups]),
          [
            [1, 0],
            [1, 1],
            [1, 0],
          ],
        );
        assert.deepEqual(result.interactions, { likes: 1, comments: 0, saves: 0 });
        assert.deepEqual(
          result.posts.map(({ id }) => id),
          [publishedId],
        );
        assert.deepEqual(result.occurrences, {
          received: 1,
          reviewed: 1,
          pending: 1,
          overdue: 1,
          median_hours: 24,
        });
        const healthMetrics = await metrics(health);
        assert.equal(healthMetrics.active, 1);
        assert.ok(healthMetrics.trend.every(({ signups }) => signups === null));
        assert.equal(healthMetrics.published, 0);
        const previousHistory = await scalar(
          "select public.giro_metrics_overview('2024-12-01','2025-01-30') as value",
        );
        assert.equal(previousHistory.grain, "week");
        assert.equal(previousHistory.previous_active, null);
        assert.equal(previousHistory.trend[0].active, null);
      },
    );
    await context.test(
      "administrador responde a uma conversa existente e não inicia atendimento",
      async () => {
        await database.exec("reset role");
        const migration = await readFile(
          new URL(
            "../supabase/migrations/202612020004_giro_admin_support_replies.sql",
            import.meta.url,
          ),
          "utf8",
        );
        await database.exec(migration);
        await database.exec(migration);
        await identity(admin);
        await assert.rejects(
          database.exec("select public.giro_send('Tentativa de iniciar','Suporte')"),
          /Use a caixa de atendimento/,
        );
        const response = await scalar(
          "select public.giro_send('Resposta administrativa','Suporte',$1) as value",
          [conversation],
        );
        assert.equal(response, conversation);
        await identity(first);
        const thread = await scalar("select public.giro_thread($1) as value", [conversation]);
        assert.ok(thread.some((item) => item.body === "Resposta administrativa"));
        await identity(second);
        const opened = await scalar(
          "select public.giro_send('Preciso de ajuda','Suporte') as value",
        );
        assert.ok(opened);
        assert.notEqual(opened, conversation);
      },
    );
    await context.test(
      "anúncios aceitam gestão administrativa e vídeos apenas no período de exibição",
      async () => {
        await database.exec("reset role");
        const migration = await readFile(
          new URL("../supabase/migrations/202612020005_giro_sponsored_ads.sql", import.meta.url),
          "utf8",
        );
        await database.exec(migration);
        await database.exec(migration);
        const id = "80000000-0000-4000-8000-000000000001";
        const save = (duration = 60, type = "video/mp4") =>
          scalar(
            "select public.giro_ad_save($1,'Loja do Giro',$2,2,date_trunc('minute',now())-interval '10 min',date_trunc('minute',now())+interval '2 hours',$3) as value",
            [id, duration, type],
          );
        const active = () => scalar("select public.giro_active_ads() as value");
        const enable = (enabled) =>
          scalar("select public.giro_ad_enable($1,$2) as value", [id, enabled]);
        const canDownload = (path) =>
          scalar(
            "select count(*)::int as value from storage.objects where bucket_id='giro-ads' and name=$1",
            [path],
          );

        await identity(first);
        await assert.rejects(save(), /Acesso negado/);
        await assert.rejects(enable(true), /Acesso negado/);
        await assert.rejects(database.exec("select public.giro_admin_ads()"), /Acesso negado/);
        await identity(admin);
        await assert.rejects(save(45), /Confira patrocinador/);
        await assert.rejects(save(60, "image/jpeg"), /MP4 ou WebM/);
        const ad = await save();
        assert.equal(ad.state, "draft");
        await assert.rejects(enable(true), /Envie o vídeo/);
        await database.query("insert into storage.objects(bucket_id,name) values('giro-ads',$1)", [
          ad.path,
        ]);
        await identity(null, "anon");
        assert.deepEqual((await active()).ads, []);
        assert.equal(await canDownload(ad.path), 0);
        await identity(admin);
        await enable(true);
        assert.equal((await save()).state, "enabled");
        await identity(null, "anon");
        const shown = (await active()).ads[0];
        assert.equal(shown.id, id);
        assert.equal(shown.daily_limit, 2);
        assert.equal(shown.duration_seconds, 60);
        assert.equal(await canDownload(ad.path), 1);
        await identity(admin);
        await enable(false);
        await identity(null, "anon");
        assert.deepEqual((await active()).ads, []);
        assert.equal(await canDownload(ad.path), 0);
        await identity(admin);
        await enable(true);
        await database.query(
          "select public.giro_ad_save($1,'Loja do Giro',60,2,now()+interval '1 day',now()+interval '2 days',null)",
          [id],
        );
        await identity(null, "anon");
        assert.deepEqual((await active()).ads, []);
        assert.equal(await canDownload(ad.path), 0);
      },
    );
    await context.test(
      "notificações respeitam a preferência e isolam eventos privados",
      async () => {
        await database.exec("reset role");
        const migration = await readFile(
          new URL("../supabase/migrations/202612020006_giro_notifications.sql", import.meta.url),
          "utf8",
        );
        await database.exec(migration);
        await database.exec(migration);
        const preference = (value) =>
          scalar("select public.giro_set_notification_preference($1) as value", [value]);
        const notifications = () => scalar("select public.giro_notifications() as value");
        await identity(null, "anon");
        await assert.rejects(notifications(), /permission denied/);
        await identity(first);
        assert.equal((await notifications()).enabled, null);
        await preference(false);
        assert.equal((await notifications()).enabled, false);
        await preference(true);
        await identity(second);
        await preference(true);
        await identity(editor);
        await preference(true);
        assert.deepEqual((await notifications()).items, []);

        await database.exec("reset role");
        await database.query(
          "update public.giro_notification_preferences set enabled_since=now()-interval '1 hour', seen_through=now()-interval '1 hour'",
        );
        await database.exec(
          "update public.posts set published_at=now()-interval '2 days' where not is_demo",
        );
        const p = "90000000-0000-4000-8000-000000000001";
        const u = "90000000-0000-4000-8000-000000000002";
        await database.query(
          "insert into public.posts(id,slug,channel_id,title,summary,tags,is_demo,is_urgent,published_at) values ($1,'notificavel',$2,'Notícia nova','Resumo',array['cidade'],false,false,now()-interval '20 minutes'),($3,'urgente',$4,'Notícia urgente','Resumo',array['cidade'],false,true,now()-interval '10 minutes')",
          [p, health, u, politics],
        );
        await database.query(
          "insert into public.channel_follows(user_id,channel_id,created_at) values ($1,$2,now()-interval '2 hours') on conflict (user_id,channel_id) do update set created_at=excluded.created_at",
          [first, health],
        );
        const comment = await scalar(
          "insert into public.comments(post_id,user_id,body,created_at) values ($1,$2,'Comentário',now()-interval '9 minutes') returning id as value",
          [p, first],
        );
        await database.query(
          "insert into public.comments(post_id,user_id,parent_id,body,created_at) values($1,$2,$3,'Resposta',now()-interval '8 minutes')",
          [p, second, comment],
        );
        const report = "70000000-0000-4000-8000-000000000001";
        await database.query(
          "update public.giro_occurrences set reviewed_at=now()-interval '6 minutes' where id=$1",
          [report],
        );
        await database.query(
          "update public.giro_occurrence_notes set sent_at=now()-interval '5 minutes' where occurrence_id=$1",
          [report],
        );

        await identity(first);
        const feed = await notifications();
        assert.deepEqual(
          feed.items.map(({ kind }) => kind),
          ["reply", "urgent", "post"],
        );
        assert.equal(feed.unread, 3);
        await scalar("select public.giro_mark_notifications_read($1) as value", [feed.latest_at]);
        assert.equal((await notifications()).unread, 0);

        await identity(second);
        assert.deepEqual(
          (await notifications()).items.map(({ kind }) => kind),
          ["note", "decision", "urgent"],
        );
        await preference(false);
        assert.deepEqual((await notifications()).items, []);
        await preference(true);
        assert.deepEqual((await notifications()).items, []);

        await identity(editor);
        assert.deepEqual(
          (await notifications()).items.map(({ kind }) => kind),
          ["urgent"],
        );
      },
    );
  } finally {
    await database.close();
  }
});

test("StorePromo protege cadastros, produtos e pastas das lojas", async (context) => {
  const db = new PGlite();
  const owner = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const operator = "55555555-5555-4555-8555-555555555555";
  const identity = async (id, role = "authenticated") => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.exec(`set role ${role}`);
  };
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create schema storage;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table storage.buckets (id text primary key, name text, public boolean,
        file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth, storage, public to anon, authenticated;
      grant select, insert, delete on storage.objects to authenticated;
    `);
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/202612040001_storepromo_catalog.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/202612040002_storepromo_admin.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.query(
      "insert into auth.users values ($1, 'seller@example.test', now()), ($2, 'staff@example.test', now()), ($3, 'admin@example.test', now())",
      [owner, other, operator],
    );
    await db.query("insert into public.storepromo_admins (user_id) values ($1)", [operator]);
    const review = (id, expected, status) =>
      db.query("select public.storepromo_review_store($1, $2, $3)", [id, expected, status]);
    const register =
      "insert into public.storepromo_stores (owner_id, slug, name, description, neighborhood) values ($1, 'minha-loja', 'Minha Loja', 'Produtos locais', 'Centro') returning id, status";
    await identity(other);
    await assert.rejects(db.query(register, [owner]), { code: "42501" });
    await identity(owner);
    const {
      rows: [store],
    } = await db.query(register, [owner]);
    assert.equal(store.status, "pending");
    await assert.rejects(db.query("update public.storepromo_stores set status = 'approved'"), {
      code: "42501",
    });
    const path = `${store.id}/a15a1f23-1d94-4ed9-83c4-648c57e05cf6.webp`;
    const upload = "insert into storage.objects values ('storepromo-product-photos', $1)";
    const create =
      "insert into public.storepromo_products (store_id, name, description, price_cents, stock, image_path) values ($1, 'Café', 'Café local', 1900, 3, $2) returning id, active";
    await db.query(upload, [path]);
    const {
      rows: [product],
    } = await db.query(create, [store.id, path]);
    assert.equal(product.active, false);
    assert.equal(
      (await db.query("delete from storage.objects where name = $1 returning name", [path])).rows
        .length,
      0,
    );
    await identity(other);
    assert.equal((await db.query("select id from public.storepromo_my_store()")).rows.length, 0);
    await assert.rejects(db.query(create, [store.id, path]), { code: "42501" });
    await assert.rejects(db.query(upload, [path]), { code: "42501" });
    assert.equal(
      (
        await db.query(
          "update public.storepromo_products set active=true where id=$1 returning id",
          [product.id],
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await db.query(
          "update public.storepromo_stores set name='Outra loja' where id=$1 returning id",
          [store.id],
        )
      ).rows.length,
      0,
    );
    await identity(owner);
    assert.equal(
      (await db.query("select id from public.storepromo_my_store()")).rows[0].id,
      store.id,
    );
    await db.query("update public.storepromo_products set active=true where id=$1", [product.id]);
    await identity("", "anon");
    assert.equal((await db.query("select id from public.storepromo_stores")).rows.length, 0);
    assert.equal((await db.query("select id from public.storepromo_products")).rows.length, 0);
    await assert.rejects(db.query("select owner_id from public.storepromo_stores"), {
      code: "42501",
    });
    const queue = "select id, status from public.storepromo_admin_stores()";
    await assert.rejects(db.query(queue), { code: "42501" });
    await identity(other);
    assert.equal(
      (await db.query("select public.storepromo_is_admin() as value")).rows[0].value,
      false,
    );
    await assert.rejects(db.query(queue), { code: "42501" });
    await assert.rejects(db.query("insert into public.storepromo_admins values ($1)", [other]), {
      code: "42501",
    });
    await identity(owner);
    await assert.rejects(review(store.id, "pending", "approved"), { code: "42501" });
    await identity(operator);
    assert.equal(
      (await db.query("select public.storepromo_is_admin() as value")).rows[0].value,
      true,
    );
    assert.deepEqual((await db.query(queue)).rows, [{ id: store.id, status: "pending" }]);
    await assert.rejects(review(store.id, "pending", "pending"), { code: "22023" });
    await review(store.id, "pending", "approved");
    await assert.rejects(review(store.id, "pending", "approved"), { code: "40001" });
    assert.deepEqual((await db.query(queue)).rows, [{ id: store.id, status: "approved" }]);
    await review(store.id, "approved", "suspended");
    await identity("", "anon");
    assert.equal((await db.query("select id from public.storepromo_stores")).rows.length, 0);
    assert.equal((await db.query("select id from public.storepromo_products")).rows.length, 0);
    await identity(operator);
    await review(store.id, "suspended", "approved");
    await assert.rejects(db.query("select * from public.storepromo_store_reviews"), {
      code: "42501",
    });
    await db.exec("reset role");
    assert.equal(
      (
        await db.query(
          "select count(*)::int as value from public.storepromo_store_reviews where admin_id = $1",
          [operator],
        )
      ).rows[0].value,
      3,
    );
    await identity("", "anon");
    assert.equal((await db.query("select id from public.storepromo_stores")).rows[0].id, store.id);
    assert.equal(
      (await db.query("select id from public.storepromo_products")).rows[0].id,
      product.id,
    );
    await context.test("data publicações e republicações visíveis sem expor rascunhos", async () => {
      const dates = "select id, published_at from public.storepromo_products where active order by published_at desc nulls last, id";
      await assert.rejects(db.query(dates), { code: "42703" });
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612080004_storepromo_product_publication.sql", import.meta.url),
        "utf8",
      ));
      const original = (await db.query("select created_at from public.storepromo_products where id = $1", [product.id])).rows[0];
      await identity("", "anon");
      assert.deepEqual((await db.query(dates)).rows, [{ id: product.id, published_at: original.created_at }]);
      await identity(owner);
      await assert.rejects(db.query("update public.storepromo_products set published_at = null where id = $1", [product.id]), { code: "42501" });
      await db.query("update public.storepromo_products set active = false where id = $1", [product.id]);
      await identity("", "anon");
      assert.deepEqual((await db.query(dates)).rows, []);
      await identity(owner);
      await db.query("update public.storepromo_products set active = true where id = $1", [product.id]);
      const republished = (await db.query(dates)).rows[0];
      assert.ok(republished.published_at > original.created_at);
      await db.query("update public.storepromo_products set active = true where id = $1", [product.id]);
      assert.deepEqual((await db.query(dates)).rows, [republished]);
    });
    await identity(owner);
    await db.query("update public.storepromo_products set active=false where id=$1", [product.id]);
    await identity("", "anon");
    assert.equal((await db.query("select id from public.storepromo_products")).rows.length, 0);

    await context.test(
      "separa funções, protege as regras por loja e mede a vitrine ativa",
      async () => {
        await db.exec("reset role");
        await db.exec(
          await readFile(
            new URL(
              "../supabase/migrations/202612040003_storepromo_admin_console.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        await db.query("update public.storepromo_products set active=true, stock=0 where id=$1", [
          product.id,
        ]);
        const metricQuery = "select * from public.storepromo_admin_metrics()";
        const team = "select * from public.storepromo_admin_team()";
        const role = async () =>
          (await db.query("select public.storepromo_admin_role() as value")).rows[0].value;
        const changeRole = (email, nextRole, expected) =>
          db.query("select public.storepromo_admin_set_role($1,$2,$3)", [
            email,
            nextRole,
            expected,
          ]);
        const storeSettings = async () =>
          (await db.query("select * from public.storepromo_admin_store_settings($1)", [store.id]))
            .rows[0];
        const updateStore = (bps, note, revision) =>
          db.query("select public.storepromo_admin_update_store($1,$2,$3,$4)", [
            store.id,
            bps,
            note,
            revision,
          ]);
        const updateDefault = (bps, revision) =>
          db.query("select public.storepromo_admin_update_platform($1,$2)", [bps, revision]);

        await identity("", "anon");
        await assert.rejects(db.query(metricQuery), { code: "42501" });
        await identity(owner);
        assert.equal(await role(), null);
        await assert.rejects(storeSettings(), { code: "42501" });
        await assert.rejects(changeRole("seller@example.test", "owner", null), { code: "42501" });
        await identity(operator);
        assert.equal(await role(), "owner");
        assert.equal((await db.query(team)).rows.length, 1);
        await assert.rejects(changeRole("admin@example.test", null, "owner"), { code: "22023" });
        await assert.rejects(changeRole("unknown@example.test", "analyst", null), {
          code: "P0002",
        });

        await updateDefault(900, 1);
        assert.deepEqual(await storeSettings(), {
          commission_bps: null,
          internal_note: "",
          revision: 0,
          default_commission_bps: 900,
        });
        await updateStore(750, "  Ajuste de teste  ", 0);
        await assert.rejects(updateStore(800, "", 0), { code: "40001" });
        await assert.rejects(updateDefault(800, 1), { code: "40001" });
        assert.deepEqual(await storeSettings(), {
          commission_bps: 750,
          internal_note: "Ajuste de teste",
          revision: 1,
          default_commission_bps: 900,
        });
        await updateStore(null, "", 1);
        assert.deepEqual(await storeSettings(), {
          commission_bps: null,
          internal_note: "",
          revision: 2,
          default_commission_bps: 900,
        });

        await changeRole("STAFF@example.test", "analyst", null);
        await identity(other);
        assert.equal(await role(), "analyst");
        let metrics = (await db.query(metricQuery)).rows[0];
        assert.equal(Number(metrics.published_products), 1);
        assert.equal(Number(metrics.out_of_stock_products), 1);
        assert.equal(Number(metrics.stores_without_products), 0);
        await assert.rejects(review(store.id, "approved", "suspended"), { code: "42501" });
        await assert.rejects(db.query(queue), { code: "42501" });
        await assert.rejects(updateDefault(500, 2), { code: "42501" });
        await assert.rejects(db.query(team), { code: "42501" });

        await identity(operator);
        await assert.rejects(changeRole("staff@example.test", "operations", null), {
          code: "40001",
        });
        await changeRole("staff@example.test", "operations", "analyst");
        await identity(other);
        assert.equal(await role(), "operations");
        await assert.rejects(db.query(metricQuery), { code: "42501" });
        await assert.rejects(updateStore(500, "", 2), { code: "42501" });
        await review(store.id, "approved", "suspended");

        await identity(operator);
        metrics = (await db.query(metricQuery)).rows[0];
        assert.equal(Number(metrics.published_products), 0);
        assert.equal(Number(metrics.suspended_stores), 1);
        await changeRole("staff@example.test", null, "operations");
        await identity(other);
        assert.equal(await role(), null);
        await assert.rejects(db.query(queue), { code: "42501" });
        await db.exec("reset role");
        const audit = (
          await db.query(
            "select action,count(*)::int as recorded from public.storepromo_admin_audit group by action order by action",
          )
        ).rows;
        assert.deepEqual(audit, [
          { action: "admin_role", recorded: 3 },
          { action: "platform_settings", recorded: 1 },
          { action: "store_settings", recorded: 2 },
        ]);
      },
    );
    await context.test(
      "valida a localização comercial e preserva lojas cadastradas antes da migração",
      async () => {
        await db.exec("reset role");
        await db.exec(
          await readFile(
            new URL(
              "../supabase/migrations/202612040004_storepromo_store_location.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        await identity(owner);
        const ownLocation =
          "select city, state, street, postal_code from public.storepromo_my_store_details()";
        assert.deepEqual((await db.query(ownLocation)).rows, [
          { city: null, state: null, street: null, postal_code: null },
        ]);
        await assert.rejects(db.query("update public.storepromo_stores set city='Petrópolis'"), {
          code: "23514",
        });
        await assert.rejects(
          db.query(
            "update public.storepromo_stores set city='Petrópolis', state='RJ', street='Rua teste'",
          ),
          { code: "23514" },
        );
        const updateLocation =
          "update public.storepromo_stores set city=$2, state='RJ', street='Rua teste', street_number='120', postal_code='25620001', opening_hours='Segunda a sábado' where id=$1 returning id";
        assert.equal(
          (await db.query(updateLocation, [store.id, "Petrópolis"])).rows[0].id,
          store.id,
        );
        assert.deepEqual((await db.query(ownLocation)).rows, [
          { city: "Petrópolis", state: "RJ", street: "Rua teste", postal_code: "25620001" },
        ]);
        await identity(other);
        assert.equal((await db.query(ownLocation)).rows.length, 0);
        assert.equal((await db.query(updateLocation, [store.id, "Teresópolis"])).rows.length, 0);
        await identity("", "anon");
        assert.equal((await db.query("select city from public.storepromo_stores")).rows.length, 0);
        await assert.rejects(db.query(ownLocation), { code: "42501" });
        await identity(owner);
        await identity(operator);
        await review(store.id, "suspended", "approved");
        await identity("", "anon");
        assert.deepEqual(
          (await db.query("select city, state, postal_code from public.storepromo_stores")).rows,
          [{ city: "Petrópolis", state: "RJ", postal_code: "25620001" }],
        );
      },
    );
    await context.test("protege categorias e preços promocionais de cada loja", async () => {
      await db.exec("reset role");
      await db.exec(
        await readFile(
          new URL(
            "../supabase/migrations/202612040005_storepromo_product_offers.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await identity(owner);
      const updateOffer =
        "update public.storepromo_products set category=$2, sale_price_cents=$3 where id=$1 returning category, sale_price_cents";
      const input = [product.id, "gastronomia", 1500];
      assert.equal(
        (
          await db.query("select sale_price_cents from public.storepromo_products where id=$1", [
            product.id,
          ])
        ).rows[0].sale_price_cents,
        null,
      );
      await assert.rejects(db.query(updateOffer, [product.id, "gastronomia", 1900]), {
        code: "23514",
      });
      await assert.rejects(db.query(updateOffer, [product.id, "gastronomia", 0]), {
        code: "23514",
      });
      await assert.rejects(db.query(updateOffer, [product.id, "categoria-inexistente", 1500]), {
        code: "23514",
      });
      assert.deepEqual((await db.query(updateOffer, input)).rows, [
        { category: "gastronomia", sale_price_cents: 1500 },
      ]);

      await identity(other);
      assert.equal((await db.query(updateOffer, [product.id, "casa", 1000])).rows.length, 0);
      await identity(owner);
      await db.query("update public.storepromo_products set active=false where id=$1", [
        product.id,
      ]);
      await identity("", "anon");
      const publicOffers =
        "select category, sale_price_cents from public.storepromo_products where id=$1";
      assert.equal((await db.query(publicOffers, [product.id])).rows.length, 0);
      await identity(owner);
      await db.query("update public.storepromo_products set active=true where id=$1", [product.id]);
      await identity("", "anon");
      assert.deepEqual((await db.query(publicOffers, [product.id])).rows, [
        { category: "gastronomia", sale_price_cents: 1500 },
      ]);

      await identity(owner);
      assert.deepEqual((await db.query(updateOffer, [product.id, "gastronomia", null])).rows, [
        { category: "gastronomia", sale_price_cents: null },
      ]);
    });

    await context.test("calcula o estoque das variantes e protege alterações concorrentes", async () => {
      await db.exec("reset role");
      await db.exec(
        await readFile(
          new URL(
            "../supabase/migrations/202612070001_storepromo_product_variants.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      await identity(owner);
      const readInventory =
        "select stock, variants, inventory_revision from public.storepromo_products where id=$1";
      const updateInventory = `
        update public.storepromo_products
        set variants=$2::jsonb, stock=$3
        where id=$1 and inventory_revision=$4
        returning stock, variants, inventory_revision
      `;
      const [existing] = (await db.query(readInventory, [product.id])).rows;
      assert.deepEqual(existing.variants, []);
      assert.equal(existing.inventory_revision, 0);

      const options = [
        { id: "6e2e0fa6-12cd-4c8e-af9a-21d2a9784288", name: "Em grãos", stock: 4 },
        { id: "36e961e8-134f-4b44-89d4-0be5f79025fd", name: "Moído", stock: 0 },
      ];
      for (const invalid of [
        [{ ...options[0], stock: -1 }],
        [{ ...options[0], stock: 1.5 }],
        [{ ...options[0], stock: 1000000 }, { ...options[1], stock: 1 }],
        [options[0], { ...options[1], name: "EM GRÃOS" }],
        [options[0], { ...options[1], id: options[0].id }],
        { ...options[0] },
      ]) {
        await assert.rejects(db.query(updateInventory, [product.id, JSON.stringify(invalid), 0, 0]), {
          code: "23514",
        });
      }

      const payload = JSON.stringify(options);
      await identity(other);
      assert.equal((await db.query(updateInventory, [product.id, payload, 99, 0])).rows.length, 0);
      await identity(owner);
      assert.deepEqual((await db.query(updateInventory, [product.id, payload, 99, 0])).rows, [
        { stock: 4, variants: options, inventory_revision: 1 },
      ]);
      assert.equal((await db.query(updateInventory, [product.id, "[]", 1, 0])).rows.length, 0);

      await identity("", "anon");
      const publicInventory = "select stock, variants from public.storepromo_products where id=$1";
      assert.deepEqual((await db.query(publicInventory, [product.id])).rows, [
        { stock: 4, variants: options },
      ]);
      await assert.rejects(db.query(readInventory, [product.id]), { code: "42501" });

      await identity(owner);
      await db.query("update public.storepromo_products set active=false where id=$1", [
        product.id,
      ]);
      await identity("", "anon");
      assert.equal((await db.query(publicInventory, [product.id])).rows.length, 0);
      await identity(owner);
      assert.deepEqual((await db.query(updateInventory, [product.id, "[]", 2, 1])).rows, [
        { stock: 2, variants: [], inventory_revision: 2 },
      ]);
    });

    await context.test("acumula e resgata pontos por loja em compras confirmadas", async () => {
      await db.exec("reset role");
      await db.exec(
        await readFile(
          new URL("../supabase/migrations/202612070002_storepromo_loyalty.sql", import.meta.url),
          "utf8",
        ),
      );
      const otherStore = (await db.query(
        "insert into public.storepromo_stores (owner_id, slug, name, description, neighborhood, status) values ($1, 'outra-loja', 'Outra Loja', 'Catálogo local', 'Centro', 'approved') returning id",
        [other],
      )).rows[0].id;
      const readRule = (shop) => db.query("select * from public.storepromo_admin_loyalty_rule($1)", [shop]);
      const saveRule = (shop, bps, revision) => db.query(
        "select public.storepromo_admin_save_loyalty_rule($1,$2,$3)", [shop, bps, revision],
      );
      const record = async (shop, receipt, buyer, cents, spent = 0) => (
        await db.query("select * from public.storepromo_admin_record_loyalty_purchase($1,$2,$3,$4,$5)", [
          shop, receipt, buyer, cents, spent,
        ])
      ).rows[0];
      const wallet = () => db.query("select * from public.storepromo_my_loyalty()");

      await identity("", "anon");
      await assert.rejects(wallet(), { code: "42501" });
      await identity(owner);
      await assert.rejects(saveRule(store.id, 500, 0), { code: "42501" });
      await assert.rejects(record(store.id, "A1", owner, 10000), { code: "42501" });
      await assert.rejects(db.query("select * from public.storepromo_loyalty_purchases"), {
        code: "42501",
      });

      await identity(operator);
      assert.deepEqual((await readRule(store.id)).rows, [{ earn_bps: 0, revision: 0 }]);
      await assert.rejects(record(store.id, "A1", owner, 10000), { code: "23514" });
      await assert.rejects(saveRule(store.id, 1001, 0), { code: "23514" });
      await saveRule(store.id, 1000, 0);
      await saveRule(otherStore, 500, 0);
      await assert.rejects(saveRule(store.id, 500, 0), { code: "40001" });
      assert.deepEqual(await record(store.id, " A1 ", owner, 10009), {
        discount_cents: 0, points_credited: 1000, paid_cents: 10009,
      });
      await assert.rejects(record(store.id, "a1", other, 10009), { code: "23505" });
      await assert.rejects(record(otherStore, "a1", owner, 10009, 100), { code: "23514" });
      assert.deepEqual(await record(otherStore, "a1", owner, 10009), {
        discount_cents: 0, points_credited: 500, paid_cents: 10009,
      });
      await assert.rejects(record(store.id, "a2", other, 1500, 500), { code: "23514" });
      await assert.rejects(record(store.id, "a2", owner, 1500, 1001), { code: "23514" });
      assert.deepEqual(await record(store.id, "a2", owner, 2500, 1000), {
        discount_cents: 1000, points_credited: 150, paid_cents: 1500,
      });

      await saveRule(store.id, 0, 1);
      assert.deepEqual(await record(store.id, "a1", owner, 10009), {
        discount_cents: 0, points_credited: 1000, paid_cents: 10009,
      });
      assert.deepEqual(await record(store.id, "a3", owner, 500, 100), {
        discount_cents: 100, points_credited: 0, paid_cents: 400,
      });
      await assert.rejects(record(store.id, "a4", owner, 500, 100), { code: "23514" });

      await identity("", "anon");
      assert.deepEqual(
        (await db.query("select loyalty_earn_bps from public.storepromo_stores where id=$1", [otherStore])).rows,
        [{ loyalty_earn_bps: 500 }],
      );
      await identity(owner);
      assert.deepEqual((await wallet()).rows, [
        { store_id: store.id, store_name: "Minha Loja", points: 50, can_redeem: true },
        { store_id: otherStore, store_name: "Outra Loja", points: 500, can_redeem: true },
      ]);
      await identity(other);
      assert.deepEqual((await wallet()).rows, []);

      await identity(operator);
      await review(otherStore, "approved", "suspended");
      await assert.rejects(record(otherStore, "a2", owner, 1000, 100), { code: "23514" });
      await identity(owner);
      assert.equal((await wallet()).rows[1].can_redeem, false);
    });

    await context.test("reserva o estoque e baixa uma vez após o pagamento do pedido", async () => {
      await db.exec("reset role; create role service_role bypassrls;");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612070003_storepromo_checkout.sql", import.meta.url),
        "utf8",
      ));
      await identity(owner);
      await db.query(
        "update public.storepromo_products set active=true, stock=2, sale_price_cents=1500 where id=$1",
        [product.id],
      );
      const reserve = async (buyer, quantity, variant = null) => (await db.query(
        "select * from public.storepromo_reserve_checkout($1,$2,$3,$4,$5,$6)",
        [buyer, store.id, product.id, variant, quantity, "1234"],
      )).rows[0];
      const sync = (orderId, status, total, reference = "ORD00001", update = "2026-12-07T12:00:00Z") =>
        db.query("select public.storepromo_sync_checkout($1,$2,$3,$4,$5,$6)",
          [orderId, reference, "1234", total, status, update],
        );
      await assert.rejects(reserve(owner, 2), { code: "42501" });
      await identity("", "service_role");
      const first = await reserve(owner, 2);
      assert.equal(first.total_cents, 3000);
      assert.equal((await reserve(owner, 2)).id, first.id);
      await assert.rejects(reserve(other, 1), { code: "23514" });
      await assert.rejects(sync(first.id, "paid", 2900), { code: "23514" });
      await sync(first.id, "paid", 3000);
      await sync(first.id, "paid", 3000);
      await sync(first.id, "pending", 3000, "ORD00001", "2026-12-07T11:59:00Z");
      assert.equal((await db.query("select status from public.storepromo_checkout_orders where id=$1", [first.id])).rows[0].status, "paid");
      await assert.rejects(reserve(other, 1), { code: "23514" });
      await identity(owner);
      assert.equal((await db.query("select stock from public.storepromo_products where id=$1", [product.id])).rows[0].stock, 0);
      await assert.rejects(db.query("select * from public.storepromo_checkout_orders"), { code: "42501" });

      const variant = { id: "6e2e0fa6-12cd-4c8e-af9a-21d2a9784288", name: "Em grãos", stock: 3 };
      await db.query("update public.storepromo_products set variants=$2::jsonb where id=$1", [product.id, JSON.stringify([variant])]);
      await identity("", "service_role");
      await assert.rejects(reserve(owner, 2), { code: "22023" });
      const waiting = await reserve(owner, 2, variant.id);
      await assert.rejects(reserve(other, 2, variant.id), { code: "23514" });
      await sync(waiting.id, "canceled", 3000, "ORD00002");
      const second = await reserve(other, 2, variant.id);
      await sync(second.id, "paid", 3000, "ORD00003");
      await identity(owner);
      assert.deepEqual((await db.query("select stock, variants from public.storepromo_products where id=$1", [product.id])).rows[0], {
        stock: 1, variants: [{ ...variant, stock: 1 }],
      });
    });

    await context.test("protege o selo de promoção por loja e valida os campos", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612080002_storepromo_daily_promotion.sql", import.meta.url),
        "utf8",
      ));
      const offer = (date, label) => db.query(
        "update public.storepromo_products set promotion_date=$2, promotion_label=$3 where id=$1",
        [product.id, date, label],
      );
      const read = () => db.query(
        "select promotion_date::text, promotion_label from public.storepromo_products where id=$1",
        [product.id],
      );
      await identity(owner);
      assert.deepEqual((await read()).rows[0], { promotion_date: null, promotion_label: null });
      await assert.rejects(offer(null, "Especial"), { code: "23514" });
      await assert.rejects(offer("2026-12-08", "a".repeat(33)), { code: "23514" });
      await offer("2026-12-08", "Especial da casa");
      await identity(other);
      assert.equal((await offer("2026-12-09", "Outra oferta")).affectedRows, 0);
      await identity("", "anon");
      assert.deepEqual((await read()).rows[0], {
        promotion_date: "2026-12-08", promotion_label: "Especial da casa",
      });
      await assert.rejects(offer(null, null), { code: "42501" });
    });

    await context.test("preserva produtos existentes e impede checkout para itens feitos sob pedido", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612080001_storepromo_made_to_order.sql", import.meta.url),
        "utf8",
      ));
      const inventory = () => db.query(
        "select made_to_order, stock, variants, inventory_revision from public.storepromo_products where id=$1",
        [product.id],
      );
      const mode = (enabled) => db.query(
        "update public.storepromo_products set made_to_order=$2, variants=$3::jsonb, stock=0 where id=$1",
        [product.id, enabled, JSON.stringify([{ ...variant, stock: 0 }])],
      );
      const reserve = () => db.query(
        "select * from public.storepromo_reserve_checkout($1,$2,$3,$4,1,$5)",
        [owner, store.id, product.id, variant.id, "1234"],
      );
      const variant = { id: "6e2e0fa6-12cd-4c8e-af9a-21d2a9784288", name: "Em grãos" };
      await identity(owner);
      const before = (await inventory()).rows[0];
      assert.equal(before.made_to_order, false);
      assert.equal(before.stock, 1);
      await assert.rejects(db.query(
        "update public.storepromo_products set made_to_order=true where id=$1", [product.id],
      ), { code: "23514" });
      await identity("", "service_role");
      await reserve();
      await identity(owner);
      await assert.rejects(mode(true), { code: "55000" });
      await db.exec("reset role");
      await db.query(
        "update public.storepromo_checkout_orders set expires_at=now() where product_id=$1 and status=$2",
        [product.id, "pending"],
      );
      await identity(owner);
      await mode(true);
      const after = (await inventory()).rows[0];
      assert.deepEqual(after, {
        made_to_order: true, stock: 0, variants: [{ ...variant, stock: 0 }],
        inventory_revision: before.inventory_revision + 1,
      });
      await identity("", "service_role");
      await assert.rejects(reserve(), { code: "23514" });
      await identity(other);
      assert.equal((await mode(false)).affectedRows, 0);
      await identity(owner);
      await mode(false);
      assert.equal((await inventory()).rows[0].inventory_revision, after.inventory_revision + 1);
    });

    await context.test("protege o nome e o endereço do comprador por conta", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612080003_storepromo_buyer_profiles.sql", import.meta.url),
        "utf8",
      ));
      const save = (name, cep) => db.query(
        "insert into public.storepromo_buyer_profiles (full_name, postal_code, street, street_number, neighborhood, city, state) values ($1, $2, $3, $4, $5, $6, $7) on conflict (user_id) do update set full_name = excluded.full_name returning user_id, full_name, postal_code",
        [name, cep, "Rua de Exemplo", "12", "Centro", "Petrópolis", "RJ"],
      );
      const profiles = "select user_id, full_name, postal_code from public.storepromo_buyer_profiles";
      await identity("", "anon");
      await assert.rejects(db.query(profiles), { code: "42501" });
      await identity(owner);
      await assert.rejects(save("Pessoa de Teste", "12"), { code: "23514" });
      assert.deepEqual((await save("Pessoa de Teste", "25620001")).rows[0], {
        user_id: owner, full_name: "Pessoa de Teste", postal_code: "25620001",
      });
      assert.equal((await save("Pessoa de Exemplo", "25620001")).rows[0].full_name, "Pessoa de Exemplo");
      await identity(other);
      assert.deepEqual((await db.query(profiles)).rows, []);
      const spoof = "insert into public.storepromo_buyer_profiles (user_id, full_name, postal_code, street, street_number, neighborhood, city, state) values ($1, $2, $3, $4, $5, $6, $7, $8)";
      await assert.rejects(db.query(spoof, [owner, "Outro Comprador", "25620001", "Rua de Exemplo", "3", "Centro", "Petrópolis", "RJ"]), { code: "42501" });
      assert.equal((await db.query("update public.storepromo_buyer_profiles set full_name=$1 where user_id=$2", ["Outro Comprador", owner])).affectedRows, 0);
      await identity("", "service_role");
      assert.deepEqual((await db.query("select user_id from public.storepromo_buyer_profiles")).rows, [{ user_id: owner }]);
      await assert.rejects(db.query(profiles), { code: "42501" });
    });

    await context.test("favoritos de loja são privados e aceitam apenas lojas aprovadas", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612090001_storepromo_store_favorites.sql", import.meta.url),
        "utf8",
      ));
      await db.query("update public.storepromo_stores set status = 'approved' where id = $1", [store.id]);
      const list = () => db.query("select user_id, store_id from public.storepromo_store_favorites");
      const favorite = () => db.query(
        "insert into public.storepromo_store_favorites (store_id) values ($1) on conflict (user_id, store_id) do nothing",
        [store.id],
      );
      const remove = (id) => db.query("delete from public.storepromo_store_favorites where user_id = $1", [id]);

      await identity("", "anon");
      await assert.rejects(list(), { code: "42501" });
      await assert.rejects(favorite(), { code: "42501" });
      await identity(owner);
      assert.equal((await favorite()).affectedRows, 1);
      assert.equal((await favorite()).affectedRows, 0);
      assert.deepEqual((await list()).rows, [{ user_id: owner, store_id: store.id }]);
      await identity(other);
      assert.deepEqual((await list()).rows, []);
      assert.equal((await remove(owner)).affectedRows, 0);
      await assert.rejects(db.query(
        "insert into public.storepromo_store_favorites (user_id, store_id) values ($1, $2)",
        [owner, store.id],
      ), { code: "42501" });
      await favorite();
      await identity(owner);
      assert.equal((await remove(owner)).affectedRows, 1);
      assert.deepEqual((await list()).rows, []);
      await identity(other);
      assert.deepEqual((await list()).rows, [{ user_id: other, store_id: store.id }]);

      await db.exec("reset role");
      await db.query("update public.storepromo_stores set status = 'suspended' where id = $1", [store.id]);
      await identity(owner);
      await assert.rejects(favorite(), { code: "42501" });
    });

    await context.test("favoritos de produto isolam compradores e exigem produto publicado em loja aprovada", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612090002_storepromo_product_favorites.sql", import.meta.url),
        "utf8",
      ));
      await db.query("update public.storepromo_stores set status = 'approved' where id = $1", [store.id]);
      await db.query("update public.storepromo_products set active = true where id = $1", [product.id]);
      const list = () => db.query("select user_id, product_id from public.storepromo_product_favorites");
      const favorite = () => db.query(
        "insert into public.storepromo_product_favorites (product_id) values ($1) on conflict (user_id, product_id) do nothing",
        [product.id],
      );
      const remove = (userId) => db.query(
        "delete from public.storepromo_product_favorites where user_id = $1 and product_id = $2",
        [userId, product.id],
      );

      await identity("", "anon");
      await assert.rejects(list(), { code: "42501" });
      await assert.rejects(favorite(), { code: "42501" });
      await identity(owner);
      assert.equal((await favorite()).affectedRows, 1);
      assert.equal((await favorite()).affectedRows, 0);
      assert.deepEqual((await list()).rows, [{ user_id: owner, product_id: product.id }]);
      await identity(other);
      assert.deepEqual((await list()).rows, []);
      assert.equal((await remove(owner)).affectedRows, 0);
      await assert.rejects(db.query(
        "insert into public.storepromo_product_favorites (user_id, product_id) values ($1, $2)",
        [owner, product.id],
      ), { code: "42501" });
      await favorite();
      await identity(owner);
      assert.equal((await remove(owner)).affectedRows, 1);
      await identity(other);
      assert.deepEqual((await list()).rows, [{ user_id: other, product_id: product.id }]);

      await db.exec("reset role");
      await db.query("update public.storepromo_products set active = false where id = $1", [product.id]);
      await identity(owner);
      await assert.rejects(favorite(), { code: "42501" });
      await db.exec("reset role");
      await db.query("update public.storepromo_products set active = true where id = $1", [product.id]);
      await db.query("update public.storepromo_stores set status = 'suspended' where id = $1", [store.id]);
      await identity(owner);
      await assert.rejects(favorite(), { code: "42501" });
    });

    await context.test("curtidas têm contagem pública, sem duplicar reações nem expor compradores", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612090003_storepromo_product_likes.sql", import.meta.url),
        "utf8",
      ));
      await db.query("update public.storepromo_stores set status = 'approved' where id = $1", [store.id]);
      await db.query("update public.storepromo_products set active = true where id = $1", [product.id]);
      const count = async () => (await db.query(
        "select likes_count::int, liked from public.storepromo_product_like_counts(array[$1]::uuid[])",
        [product.id],
      )).rows;
      const setLike = async (liked) => (await db.query(
        "select likes_count::int, liked from public.storepromo_set_product_like($1, $2)",
        [product.id, liked],
      )).rows;

      await identity("", "anon");
      assert.deepEqual(await count(), [{ likes_count: 0, liked: false }]);
      await assert.rejects(setLike(true), { code: "42501" });
      await identity(owner);
      assert.deepEqual(await setLike(true), [{ likes_count: 1, liked: true }]);
      assert.deepEqual(await setLike(true), [{ likes_count: 1, liked: true }]);
      await assert.rejects(db.query("select user_id from public.storepromo_product_likes"), { code: "42501" });
      await identity(other);
      assert.deepEqual(await count(), [{ likes_count: 1, liked: false }]);
      assert.deepEqual(await setLike(true), [{ likes_count: 2, liked: true }]);
      await identity(owner);
      assert.deepEqual(await setLike(false), [{ likes_count: 1, liked: false }]);
      await identity("", "anon");
      assert.deepEqual(await count(), [{ likes_count: 1, liked: false }]);

      await db.exec("reset role");
      await db.query("update public.storepromo_products set active = false where id = $1", [product.id]);
      await identity(owner);
      assert.deepEqual(await count(), []);
      await assert.rejects(setLike(true), { code: "42501" });
      await db.exec("reset role");
      await db.query("update public.storepromo_products set active = true where id = $1", [product.id]);
      await db.query("update public.storepromo_stores set status = 'suspended' where id = $1", [store.id]);
      await identity(owner);
      assert.deepEqual(await count(), []);
      await assert.rejects(setLike(true), { code: "42501" });
    });

    await context.test("o fim da promoção mantém a publicação e muda o preço de novos pedidos", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612090004_storepromo_promotion_expiry.sql", import.meta.url),
        "utf8",
      ));
      await db.query("update public.storepromo_stores set status = 'approved', pickup = true where id = $1", [store.id]);
      await db.query(
        "update public.storepromo_products set active = true, made_to_order = false, variants = '[]', stock = 10, sale_price_cents = 1500, promotion_date = null, promotion_label = null where id = $1",
        [product.id],
      );
      const setExpiry = (interval) => db.query(
        "update public.storepromo_products set promotion_expires_at = clock_timestamp() + $2::interval where id = $1",
        [product.id, interval],
      );
      const reserve = async (buyer) => (await db.query(
        "select id, unit_price_cents from public.storepromo_reserve_checkout($1,$2,$3,null,1,'1234')",
        [buyer, store.id, product.id],
      )).rows[0];

      await identity(other);
      assert.equal((await setExpiry("1 hour")).affectedRows, 0);
      await identity(owner);
      assert.equal((await setExpiry("1 hour")).affectedRows, 1);
      await identity("", "service_role");
      const discounted = await reserve(owner);
      assert.equal(discounted.unit_price_cents, 1500);

      await identity(owner);
      await setExpiry("-1 second");
      await identity("", "anon");
      const expired = (await db.query(
        "select active, price_cents, promotion_expires_at < clock_timestamp() as expired from public.storepromo_products where id = $1",
        [product.id],
      )).rows[0];
      assert.equal(expired.active, true);
      assert.equal(expired.expired, true);
      await identity("", "service_role");
      assert.equal((await reserve(other)).unit_price_cents, expired.price_cents);
      assert.deepEqual(await reserve(owner), discounted);
    });

    await context.test("o lojista troca apenas a foto da própria loja e o público vê a foto publicada", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612090005_storepromo_store_avatar.sql", import.meta.url),
        "utf8",
      ));
      const first = store.id + "/3fdd01be-a121-43c9-977f-a3c68d111111.png";
      const second = store.id + "/3fdd01be-a121-43c9-977f-a3c68d222222.webp";
      const foreign = "55555555-5555-4555-8555-555555555555/3fdd01be-a121-43c9-977f-a3c68d333333.png";
      const upload = (path) => db.query(
        "insert into storage.objects (bucket_id, name) values ('storepromo-store-avatars', $1)",
        [path],
      );
      const selectPhoto = async () => (await db.query(
        "select avatar_path from public.storepromo_stores where id = $1", [store.id],
      )).rows;
      const update = (path) => db.query(
        "update public.storepromo_stores set avatar_path = $2 where id = $1", [store.id, path],
      );
      const clean = (path) => db.query(
        "delete from storage.objects where bucket_id = 'storepromo-store-avatars' and name = $1", [path],
      );

      await upload(foreign);
      await identity("", "anon");
      assert.deepEqual(await selectPhoto(), [{ avatar_path: null }]);
      await assert.rejects(upload(first), { code: "42501" });
      await assert.rejects(update(first), { code: "42501" });

      await identity(other);
      await assert.rejects(upload(first), { code: "42501" });
      assert.equal((await update(first)).affectedRows, 0);

      await identity(owner);
      await assert.rejects(update(first), { code: "23503" });
      await assert.rejects(update(foreign), { code: "23514" });
      await assert.rejects(upload(store.id + "/not-an-image.svg"), { code: "42501" });
      await upload(first);
      assert.equal((await update(first)).affectedRows, 1);
      assert.equal((await clean(first)).affectedRows, 0);
      await identity("", "anon");
      assert.deepEqual(await selectPhoto(), [{ avatar_path: first }]);

      await identity(owner);
      await upload(second);
      assert.equal((await update(second)).affectedRows, 1);
      await identity(other);
      assert.equal((await clean(first)).affectedRows, 0);
      await identity(owner);
      assert.equal((await clean(first)).affectedRows, 1);
      assert.equal((await clean(second)).affectedRows, 0);
      await identity("", "anon");
      assert.deepEqual(await selectPhoto(), [{ avatar_path: second }]);
    });

    await context.test("conta vendas pagas e protege endereço e etapas por pedido", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(new URL("../supabase/migrations/202612110001_storepromo_order_experience.sql", import.meta.url), "utf8"));
      const fresh = (await db.query(
        "insert into public.storepromo_products (store_id,name,description,stock,price_cents,active) values ($1,'Pedido atual','Produto de teste',8,1900,true) returning id",
        [store.id],
      )).rows[0].id;
      await db.query("update public.storepromo_stores set pickup=true, delivery=true, status='approved' where id=$1", [store.id]);
      const address = { full_name: "Pessoa Teste", postal_code: "22010001", street: "Rua Exemplo", street_number: "10",
        neighborhood: "Centro", city: "Rio de Janeiro", state: "RJ", address_complement: null };
      const reserve = (destination = address) => db.query(
        "select * from public.storepromo_reserve_checkout_order($1,$2,$3,null,2,'1234','delivery',$4::jsonb)",
        [other, store.id, fresh, JSON.stringify(destination)],
      );
      const totalSold = async () => (await db.query(
        "select sold_count from public.storepromo_product_sold_counts(array[$1]::uuid[])", [fresh],
      )).rows[0].sold_count;
      const details = (id) => db.query(
        "select fulfillment_status,delivery_address from public.storepromo_checkout_orders where id=$1", [id],
      );
      const advance = (id, from, to) => db.query(
        "select public.storepromo_advance_fulfillment($1,$2,$3) as success", [id, from, to],
      );
      await identity(other);
      await assert.rejects(reserve(), { code: "42501" });
      await identity("", "service_role");
      const order = (await reserve()).rows[0];
      assert.deepEqual(order.delivery_address, address);
      assert.equal((await reserve()).rows[0].id, order.id);
      await assert.rejects(reserve({ ...address, city: "Niterói" }), { code: "23514" });
      await assert.rejects(db.query("select * from public.storepromo_reserve_checkout($1,$2,$3,null,2,'1234')",
        [other, store.id, fresh]), { code: "23514" });
      await identity("", "anon");
      assert.equal(await totalSold(), 0);
      await assert.rejects(details(order.id), { code: "42501" });
      await identity(owner);
      assert.deepEqual((await details(order.id)).rows, []);
      await identity("", "service_role");
      const pay = () => db.query("select public.storepromo_sync_checkout($1,'COMMERCE01','1234',3800,'paid',now(),null)", [order.id]);
      await pay();
      await pay();
      await identity("", "anon");
      assert.equal(await totalSold(), 2);
      await identity(operator);
      assert.deepEqual((await details(order.id)).rows, []);
      assert.deepEqual((await advance(order.id, "preparing", "shipped")).rows, [{ success: false }]);
      await identity(other);
      assert.deepEqual((await details(order.id)).rows, [{ fulfillment_status: "preparing", delivery_address: address }]);
      assert.deepEqual((await advance(order.id, "preparing", "shipped")).rows, [{ success: false }]);
      await assert.rejects(db.query("select recipient_id from public.storepromo_checkout_orders where id=$1", [order.id]), { code: "42501" });
      await identity(owner);
      assert.deepEqual((await advance(order.id, "preparing", "delivered")).rows, [{ success: false }]);
      assert.deepEqual((await advance(order.id, "preparing", "shipped")).rows, [{ success: true }]);
      assert.deepEqual((await advance(order.id, "preparing", "shipped")).rows, [{ success: false }]);
      assert.deepEqual((await advance(order.id, "shipped", "delivered")).rows, [{ success: true }]);
      await identity(other);
      assert.equal((await details(order.id)).rows[0].fulfillment_status, "delivered");
    });

    await context.test("isola as conversas sobre produtos e permite resposta pelo lojista", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(new URL("../supabase/migrations/202612110002_storepromo_product_messages.sql", import.meta.url), "utf8"));
      const live = (await db.query(
        "select id from public.storepromo_products where store_id=$1 and name='Pedido atual'", [store.id],
      )).rows[0].id;
      const send = async (thread, item, body) => (await db.query(
        "select public.storepromo_send_product_message($1,$2,$3) as id", [thread, item, body],
      )).rows[0].id;
      const messages = () => db.query("select body from public.storepromo_product_messages order by created_at");
      await identity("", "anon");
      await assert.rejects(send(null, live, "Olá"), { code: "42501" });
      await identity(other);
      const thread = await send(null, live, "Posso retirar hoje?");
      assert.equal(await send(null, live, "Até qual horário?"), thread);
      assert.equal((await db.query("select id from public.storepromo_product_threads")).rows.length, 1);
      await identity(operator);
      assert.deepEqual((await messages()).rows, []);
      await assert.rejects(send(thread, null, "Mensagem de outra conta"), { code: "42501" });
      await identity(owner);
      assert.equal(await send(thread, null, "Pode retirar até as 18h."), thread);
      await identity(other);
      assert.deepEqual((await messages()).rows, [
        { body: "Posso retirar hoje?" }, { body: "Até qual horário?" }, { body: "Pode retirar até as 18h." },
      ]);
    });


    await context.test("protege os vídeos privados dos anúncios e mantém as fotos anteriores", async () => {
      await db.exec("reset role; grant select on storage.objects to anon");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612110003_storepromo_product_media.sql", import.meta.url), "utf8",
      ));
      const clip = store.id + "/6e2e0fa6-12cd-4c8e-af9a-21d2a9991111.mp4";
      const missing = store.id + "/6e2e0fa6-12cd-4c8e-af9a-21d2a9992222.webm";
      const upload = (name) => db.query(
        "insert into storage.objects (bucket_id,name) values ('storepromo-product-videos',$1)", [name],
      );
      const list = () => db.query("select name from storage.objects where bucket_id='storepromo-product-videos'");
      const cleanupClip = () => db.query("delete from storage.objects where bucket_id='storepromo-product-videos' and name=$1", [clip]);
      const update = (name) => db.query(
        "update public.storepromo_products set video_path=$2 where id=$1", [product.id,name],
      );
      const buckets = (await db.query(
        "select id, public, file_size_limit from storage.buckets where id in ('storepromo-product-photos','storepromo-product-videos') order by id",
      )).rows;
      assert.deepEqual(buckets, [
        { id: "storepromo-product-photos", public: true, file_size_limit: 524288 },
        { id: "storepromo-product-videos", public: false, file_size_limit: 655360 },
      ]);
      const before = (await db.query("select image_path from public.storepromo_products where id=$1", [product.id])).rows[0];
      assert.equal(before.image_path, path);

      await identity(other);
      await assert.rejects(upload(clip), { code: "42501" });
      await identity(owner);
      await assert.rejects(upload(store.id + "/arquivo.mp4"), { code: "42501" });
      await upload(clip);
      await assert.rejects(update(missing), { code: "23503" });
      await db.query("update public.storepromo_products set active=false where id=$1", [product.id]);
      await update(clip);
      await identity("", "anon");
      assert.deepEqual((await list()).rows, []);
      await identity(owner);
      assert.deepEqual((await list()).rows, [{ name: clip }]);
      assert.equal((await cleanupClip()).affectedRows, 0);
      await db.query("update public.storepromo_products set active=true where id=$1", [product.id]);
      await identity("", "anon");
      assert.deepEqual((await list()).rows, [{ name: clip }]);
      await identity(other);
      assert.equal((await cleanupClip()).affectedRows, 0);
      await identity(owner);
      await update(null);
      assert.equal((await cleanupClip()).affectedRows, 1);
      assert.deepEqual((await db.query("select image_path from public.storepromo_products where id=$1", [product.id])).rows[0], before);
    });


    await context.test("guarda o recado no pedido sem expor dados a outras contas", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612110004_storepromo_checkout_note.sql", import.meta.url), "utf8",
      ));
      const fresh = (await db.query(
        "insert into public.storepromo_products (store_id,name,description,stock,price_cents,active) values ($1,'Com recado','Produto de teste',4,1900,true) returning id",
        [store.id],
      )).rows[0].id;
      const reserve = (note) => db.query(
        "select id,buyer_note,total_cents from public.storepromo_reserve_checkout_with_note($1,$2,$3,null,1,'1234','pickup',null,$4)",
        [other, store.id, fresh, note],
      );
      const noteFor = (id) => db.query(
        "select buyer_note from public.storepromo_checkout_orders where id=$1", [id],
      );
      await identity(other);
      await assert.rejects(reserve("Deixar na portaria"), { code: "42501" });
      await identity("", "service_role");
      await assert.rejects(reserve("a".repeat(301)), { code: "22023" });
      const order = (await reserve(" Deixar na portaria ")).rows[0];
      assert.equal(order.buyer_note, "Deixar na portaria");
      assert.equal(order.total_cents, 1900);
      assert.equal((await reserve("Deixar na portaria")).rows[0].id, order.id);
      await assert.rejects(reserve("Outro recado"), { code: "23514" });
      await identity(owner);
      assert.deepEqual((await noteFor(order.id)).rows, []);
      await identity(other);
      assert.deepEqual((await noteFor(order.id)).rows, [{ buyer_note: "Deixar na portaria" }]);
      await identity(operator);
      assert.deepEqual((await noteFor(order.id)).rows, []);
      await identity("", "service_role");
      await db.query("select public.storepromo_sync_checkout($1,'COMMNOTE01','1234',1900,'paid',now(),null)", [order.id]);
      await identity(owner);
      assert.deepEqual((await noteFor(order.id)).rows, [{ buyer_note: "Deixar na portaria" }]);
    });

    await context.test("respeita a modalidade do produto sem mudar os anúncios antigos", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612110005_storepromo_product_fulfillment.sql", import.meta.url), "utf8",
      ));
      await db.query("update public.storepromo_stores set pickup=true, delivery=true where id=$1", [store.id]);
      const itemId = (await db.query(
        "insert into public.storepromo_products (store_id,name,description,stock,price_cents,active) values ($1,'Modalidade','Teste',4,1900,true) returning id",
        [store.id],
      )).rows[0].id;
      const change = (id, mode) => db.query(
        "update public.storepromo_products set fulfillment_mode=$2 where id=$1 returning fulfillment_mode",
        [id, mode],
      );
      const readMode = (id) => db.query("select fulfillment_mode from public.storepromo_products where id=$1", [id]);
      const reserve = (method, address) => db.query(
        "select fulfillment_method from public.storepromo_reserve_checkout_order($1,$2,$3,null,1,'1234',$4,$5)",
        [other, store.id, itemId, method, address],
      );
      await identity(other);
      assert.deepEqual((await change(itemId, "delivery")).rows, []);
      await identity(owner);
      await assert.rejects(change(itemId, "posta"), { code: "23514" });
      assert.deepEqual((await change(itemId, "delivery")).rows, [{ fulfillment_mode: "delivery" }]);
      await identity("", "anon");
      assert.deepEqual((await readMode(product.id)).rows, [{ fulfillment_mode: null }]);
      assert.deepEqual((await readMode(itemId)).rows, [{ fulfillment_mode: "delivery" }]);
      await identity("", "service_role");
      await assert.rejects(reserve("pickup", null), { code: "P0002" });
      const address = {
        full_name: "Pessoa Teste", postal_code: "22010001", street: "Rua de Teste",
        street_number: "12", neighborhood: "Centro", city: "Rio de Janeiro", state: "RJ",
      };
      assert.deepEqual((await reserve("delivery", address)).rows, [{ fulfillment_method: "delivery" }]);
    });

    await context.test("valida e preserva a retirada na reserva do pedido", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612140001_storepromo_pickup.sql", import.meta.url), "utf8",
      ));
      const id = (await db.query(
        "insert into public.storepromo_products (store_id,name,description,stock,price_cents,active) values ($1,'Retirada','Teste',4,1900,true) returning id",
        [store.id],
      )).rows[0].id;
      const reserve = (name, date, time, note = null) => db.query(
        "select id,pickup_details,buyer_note from public.storepromo_reserve_pickup($1,$2,$3,null,1,'1234',$4,$5,$6,$7)",
        [other, store.id, id, name, date, time, note],
      );
      const read = (order) => db.query("select pickup_details from public.storepromo_checkout_orders where id=$1", [order]);
      const date = "2099-04-20";
      await identity(other);
      await assert.rejects(reserve("Ana", date, "14:30"), { code: "42501" });
      await identity("", "service_role");
      await assert.rejects(reserve(" ", date, "14:30"), { code: "22023" });
      await assert.rejects(reserve("Ana", date, "25:00"), { code: "22023" });
      await assert.rejects(reserve("Ana", "2000-01-01", "14:30"), { code: "23514" });
      const order = (await reserve(" Ana ", date, "14:30")).rows[0];
      const pickup = { name: "Ana", date, time: "14:30" };
      assert.deepEqual(order.pickup_details, pickup);
      await assert.rejects(reserve("Ana", date, "15:30", "Outro"), { code: "23514" });
      assert.deepEqual((await reserve("Ana", date, "14:30")).rows, [order]);
      assert.deepEqual((await reserve("Ana", date, "14:30", "Teste")).rows, [{ ...order, buyer_note: "Teste" }]);
      await identity(other);
      assert.deepEqual((await read(order.id)).rows, [{ pickup_details: pickup }]);
    });

    await context.test("reserva e confirma o carrinho inteiro sem baixa parcial ou duplicada", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(
        new URL("../supabase/migrations/202612140002_storepromo_cart_payment.sql", import.meta.url), "utf8",
      ));
      const ids = (await db.query(
        "insert into public.storepromo_products (store_id,name,description,stock,price_cents,active) select $1,'Carrinho '||n,'Teste',4,1900,true from generate_series(1,2) n returning id",
        [store.id],
      )).rows.map(row => row.id).sort();
      const items = ids.map((product, i) => ({ product, variant: null, quantity: i+1, method: i ? "delivery" : "pickup" }));
      const address = {
        full_name: "Pessoa Teste", postal_code: "22010001", street: "Rua de Teste",
        street_number: "12", neighborhood: "Centro", city: "Rio de Janeiro", state: "RJ",
      };
      const pickup = { name: "Ana", date: "2099-04-20", time: "14:30" };
      const reserve = lines => db.query(
        "select id,payment_group,total_cents,fulfillment_method,pickup_details,delivery_address,buyer_note from public.storepromo_reserve_cart($1,$2,'1234',$3,$4,$5,'Teste')",
        [other,store.id,JSON.stringify(lines),address,pickup],
      );
      const stock = async () => {
        await db.exec("reset role");
        const result = await db.query("select stock from public.storepromo_products where id in ($1,$2) order by id", ids);
        await identity("", "service_role");
        return result.rows.map(row => row.stock);
      };
      const sync = (id, provider, total, state) => db.query(
        "select public.storepromo_sync_checkout($1,$2,'1234',$3,$4,now(),null)", [id,provider,total,state],
      );
      await identity(other);
      await assert.rejects(reserve(items), { code: "42501" });
      await identity("", "service_role");
      await assert.rejects(reserve([items[0],items[0]]), { code: "22023" });
      await assert.rejects(reserve([items[0],{ ...items[1], quantity: 5 }]), { code: "23514" });
      assert.equal((await db.query("select count(*) from public.storepromo_checkout_orders where product_id=$1",[ids[0]])).rows[0].count,0);
      const lines = (await reserve(items)).rows;
      assert.equal(lines.length,2);
      const group = lines[0].id;
      assert.equal(lines[1].payment_group,group);
      assert.deepEqual(lines[0].pickup_details,pickup);
      assert.deepEqual(lines[1].delivery_address,address);
      assert.equal(lines[1].buyer_note,"Teste");
      assert.deepEqual((await reserve([...items].reverse())).rows,lines);
      await assert.rejects(reserve([{...items[0],quantity:2},items[1]]), { code: "23514" });
      await assert.rejects(db.query("select * from public.storepromo_reserve_checkout($1,$2,$3,null,1,'1234')",[other,store.id,ids[0]]), { code:"23514" });
      await assert.rejects(sync(group,"cart1",1900,"paid"), { code:"23514" });
      await assert.rejects(sync(lines[1].id,"cart1",5700,"paid"), { code:"23514" });
      await sync(group,"cart1",5700,"pending");
      await sync(group,"cart1",5700,"paid");
      await sync(group,"cart1",5700,"paid");
      assert.deepEqual(await stock(),[3,2]);
      const second = (await reserve(items)).rows[0].id;
      await db.exec("reset role");
      await db.query("update public.storepromo_products set active=false where id=$1",[ids[1]]);
      await identity("", "service_role");
      await sync(second,"cart2",5700,"paid");
      assert.deepEqual(await stock(),[3,2]);
      assert.deepEqual((await db.query("select status from public.storepromo_checkout_orders where payment_group=$1",[second])).rows,
        [{status:"review"},{status:"review"}]);
    });

    await context.test("Moderação bloqueia republicação, audita decisões e libera como rascunho", async () => {
      await db.exec("reset role");
      await db.exec(await readFile(new URL(
        "../supabase/migrations/202612160001_storepromo_product_moderation.sql", import.meta.url,
      ), "utf8"));
      const id = (await db.query(
        "insert into public.storepromo_products(store_id,name,description,price_cents,stock,active) values ($1,'Teste Moderado','Produto',500,2,true) returning id",
        [store.id],
      )).rows[0].id;
      const list = async (blocked) => (await db.query(
        "select * from public.storepromo_admin_products($1,'teste moderado')", [blocked],
      )).rows;
      const decide = (revision, blocked, reason = "Revisão manual") =>
        db.query("select public.storepromo_moderate_product($1,$2,$3,$4)", [id, revision, blocked, reason]);
      const publish = () => db.query("update public.storepromo_products set active=true where id=$1 returning id", [id]);
      const visible = async () => (await db.query("select id from public.storepromo_products where id=$1", [id])).rows.length;
      await identity("", "anon");
      assert.equal(await visible(), 1);
      await assert.rejects(list(false), { code: "42501" });
      await identity(owner);
      await assert.rejects(decide("0", true), { code: "42501" });
      await identity(operator);
      const [{ revision }] = await list(false);
      await db.query("select public.storepromo_admin_set_role('staff@example.test','analyst',null)");
      await identity(other);
      await assert.rejects(list(false), { code: "42501" });
      await assert.rejects(decide(revision, true), { code: "42501" });
      await identity(operator);
      await db.query("select public.storepromo_admin_set_role('staff@example.test','operations','analyst')");
      await identity(other);
      await assert.rejects(decide(revision, true, "  "), { code: "22023" });
      await decide(revision, true);
      const [blocked] = await list(true);
      assert.equal(blocked.reason, "Revisão manual");
      await assert.rejects(decide(revision, false), { code: "40001" });
      await identity("", "anon");
      assert.equal(await visible(), 0);
      await identity(owner);
      await assert.rejects(publish(), { code: "23514" });
      await assert.rejects(db.query("update public.storepromo_products set moderation_blocked=false where id=$1", [id]), { code: "42501" });
      await identity(operator);
      await decide(blocked.revision, false);
      await identity("", "anon");
      assert.equal(await visible(), 0);
      await identity(owner);
      assert.equal((await publish()).rows.length, 1);
      await db.exec("reset role");
      assert.deepEqual((await db.query(
        "select action, actor_id from public.storepromo_admin_audit where subject_id=$1 order by id", [id],
      )).rows, [{ action: "product_block", actor_id: other }, { action: "product_release", actor_id: operator }]);
    });
  } finally {
    await db.close();
  }
});

test("StorePromo registra pedidos de exclusão somente para a própria conta", async () => {
  const db = new PGlite();
  const first = "10000000-0000-4000-8000-000000000001";
  const second = "10000000-0000-4000-8000-000000000002";
  const request = () => db.query("select public.storepromo_request_account_deletion() as requested_at");
  const pending = () => db.query("select user_id from public.storepromo_account_deletion_requests");
  const actAs = async (role, user = "") => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await db.exec(`set role ${role}`);
  };

  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth, public to anon, authenticated, service_role;
    `);
    await db.query("insert into auth.users (id) values ($1), ($2)", [first, second]);
    await db.exec(await readFile(new URL(
      "../supabase/migrations/202612100001_storepromo_account_deletion_requests.sql",
      import.meta.url,
    ), "utf8"));

    await actAs("anon");
    await assert.rejects(request(), { code: "42501" });
    await assert.rejects(pending(), { code: "42501" });
    await actAs("authenticated");
    await assert.rejects(request(), { code: "42501" });

    await actAs("authenticated", first);
    const original = (await request()).rows[0].requested_at;
    assert.ok(original);
    assert.deepEqual((await request()).rows[0].requested_at, original);
    assert.deepEqual((await pending()).rows, [{ user_id: first }]);
    await assert.rejects(
      db.query("insert into public.storepromo_account_deletion_requests (user_id) values ($1)", [second]),
      { code: "42501" },
    );

    await actAs("authenticated", second);
    assert.deepEqual((await pending()).rows, []);
    await request();
    assert.deepEqual((await pending()).rows, [{ user_id: second }]);
    await actAs("service_role");
    assert.equal((await pending()).rows.length, 2);
    await assert.rejects(db.query("delete from public.storepromo_account_deletion_requests"), { code: "42501" });
  } finally {
    await db.close();
  }
});
