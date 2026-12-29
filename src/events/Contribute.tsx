import { useRef, useEffect, useState } from "react";
import { ImagePlus, X, CheckCircle2 } from "lucide-react";
import { cities, kinds, type City, type Feed } from "./data";
import { posterFields, recognize } from "./posterFields";

export function Contribute({
  city,
  feed,
  close,
}: {
  city: City;
  feed?: Feed;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    form = useRef<HTMLFormElement>(null);
  const [claim, setClaim] = useState(false),
    [weekly, repeat] = useState(false),
    [busy, setBusy] = useState(false),
    [message, notice] = useState(""),
    [receipt, complete] = useState(""),
    [cityId, setCity] = useState(city);
  const places = Array.from(
    new Set(feed?.items.filter((e) => e.city === cityId).map((e) => e.venue)),
  ).sort();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  function read(s: string) {
    const fields = posterFields(s, places);
    for (const [key, value] of Object.entries(fields)) {
      const el = form.current?.elements.namedItem(
        key,
      ) as HTMLInputElement | null;
      if (el && value && (!el.value || key === "kind")) el.value = value;
    }
    notice(
      s.trim()
        ? "已提取候选信息，请核对名称、日期和地点。"
        : "没有识别到文字，可以直接填写。",
    );
  }
  return (
    <dialog
      className="contribute"
      aria-label="活动投稿与场馆认领"
      ref={dialog}
      onCancel={close}
    >
      <div className="contributeHead">
        <h2>
          {cities[cityId]} · {claim ? "认领场馆" : "分享活动"}
        </h2>
        <button title="关闭投稿" onClick={close}>
          <X />
        </button>
      </div>
      {receipt ? (
        <div className="receipt">
          <CheckCircle2 />
          <h3>已提交，等待核实</h3>
          <p>回执编号 {receipt.slice(0, 8)}</p>
          <button onClick={close}>回到地图</button>
        </div>
      ) : (
        <form
          ref={form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const data = Object.fromEntries(new FormData(e.currentTarget));
            delete data.copy;
            setBusy(true);
            notice("正在提交…");
            try {
              const res = await fetch("/api/inbox", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...data,
                  type: claim ? "claim" : "event",
                  city: cityId,
                  weekly: !claim && weekly,
                }),
              });
              const result = await res.json();
              if (res.status === 201 && result.id) complete(result.id);
              else notice(result.message || "暂时无法保存，请稍后再试。");
            } catch {
              notice("没有收到回执，填写内容已保留，请稍后再试。");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="modes">
            {["活动投稿", "场馆认领"].map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={claim === !!i}
                disabled={busy}
                onClick={() => {
                  setClaim(!!i);
                  notice("");
                }}
              >
                {name}
              </button>
            ))}
          </div>
          {!claim && (
            <>
              <label className="upload">
                <ImagePlus />
                从海报识别
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={busy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    e.target.value = "";
                    setBusy(true);
                    notice("正在载入中文识别组件…");
                    try {
                      const raw = await recognize(file, notice);
                      if (form.current) {
                        (
                          form.current.elements.namedItem(
                            "copy",
                          ) as HTMLTextAreaElement
                        ).value = raw;
                        read(raw);
                      }
                    } catch {
                      notice("这张图未能识别，请粘贴文字或手动填写。");
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
              <p>图片只在本机识别。也可以粘贴公众号、抖音或小红书文案。</p>
              <div className="paste">
                <textarea
                  rows={2}
                  aria-label="海报文字"
                  name="copy"
                  placeholder="活动文案或识别结果"
                />
                <button
                  type="button"
                  onClick={() =>
                    read(
                      (
                        form.current!.elements.namedItem(
                          "copy",
                        ) as HTMLTextAreaElement
                      ).value,
                    )
                  }
                >
                  提取信息
                </button>
              </div>
              <label>
                活动名称
                <input name="title" required maxLength={120} />
              </label>
            </>
          )}
          <div className="pair">
            <label>
              城市
              <select
                value={cityId}
                onChange={(e) => setCity(e.target.value as City)}
              >
                {Object.entries(cities).map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {!claim && (
              <label>
                类别
                <select name="kind">
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label>
            场馆或集合点
            <input
              name="venue"
              required
              list="places"
              maxLength={100}
              placeholder="可填新场馆及详细地址"
            />
            <datalist id="places">
              {places.map((v) => (
                <option value={v} key={v} />
              ))}
            </datalist>
          </label>
          {!claim && (
            <>
              <div className="pair">
                <label>
                  开始日期
                  <input type="date" name="start" required />
                </label>
                <label>
                  结束日期
                  <input type="date" name="end" required={weekly} />
                </label>
                <label>
                  开始时间
                  <input type="time" name="time" required={weekly} />
                </label>
                <label>
                  费用
                  <input name="price" maxLength={50} placeholder="免费或票价" />
                </label>
              </div>
              <label className="repeat">
                <input
                  type="checkbox"
                  checked={weekly}
                  onChange={(e) => repeat(e.target.checked)}
                />
                每周同一天，持续到结束日期
              </label>
            </>
          )}
          <label>
            {claim ? "场馆官方主页或证明链接" : "活动原文或报名链接"}
            <input
              type="url"
              name="url"
              required
              placeholder="https://"
              maxLength={2048}
            />
          </label>
          <label>
            {claim ? "所属机构" : "主办方（选填）"}
            <input name="label" required={claim} maxLength={80} />
          </label>
          <label>
            {claim ? "工作邮箱或其他联系方式" : "联系方式（选填，不公开）"}
            <input name="contact" required={claim} maxLength={150} />
          </label>
          <label>
            {claim ? "身份及认领说明" : "活动简介（选填）"}
            <textarea rows={2} name="desc" maxLength={1000} />
          </label>
          <p>
            {claim
              ? "核实机构身份后联系你，提交申请不会直接修改场馆信息。"
              : "核实时间、场馆和来源后收录到地图。"}
          </p>
          <div className="send">
            <output aria-live="polite">{message}</output>
            <button disabled={busy} type="submit">
              {claim ? "提交认领" : "提交活动"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
