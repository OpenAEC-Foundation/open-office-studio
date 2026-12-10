use std::hint::black_box;
use std::time::Instant;
#[path="upstream_utf16_production.rs"] mod upstream;
use upstream::{Utf16Index,RunTexts};
fn reference_utf16_len(text: &str) -> usize {
    text.encode_utf16().count()
}

/// Slice using UTF-16 offsets. Start/end are snapped to
/// scalar boundaries so malformed hand-authored envelopes cannot split a
/// surrogate pair; authoritative cluster metadata already lands on grapheme
/// boundaries and therefore passes through unchanged.
fn reference_slice_utf16(text: &str, start: usize, end: usize) -> String {
    reference_slice_utf16_with_total(text, reference_utf16_len(text), start, end)
}

/// [`reference_slice_utf16`] with the text's utf16 length precomputed, so per-line run
/// slicing measures each run once instead of once per bound.
fn reference_slice_utf16_with_total(text: &str, total: usize, start: usize, end: usize) -> String {
    let start = start.min(total);
    let end = end.max(start).min(total);
    let mut units = 0usize;
    text.chars()
        .filter_map(|ch| {
            let next = units + ch.len_utf16();
            let keep = units >= start && next <= end;
            units = next;
            keep.then_some(ch)
        })
        .collect()
}


#[test]
fn upstream_matches_pinned_reference() {
 let cases=["", "ASCII", "a\r\n\t z", "één café", "e\u{301}", "a😀b", "👩\u{200d}💻", "مرحبا שלום", "中日한", "a\u{0}z"];
 let mut comparisons=0;
 for text in cases { for repetitions in [1,2,40] { let text=text.repeat(repetitions); let index=Utf16Index::new(&text); let total=text.encode_utf16().count(); assert_eq!(index.len(),total);
  for start in 0..total+4 { for end in [0,start.saturating_sub(1),start,start+1,start+2,start+5,total,total+3] {
   assert_eq!(index.whole_scalars(start,end),reference_slice_utf16(&text,start,end),"{text:?} {start} {end}");comparisons+=1;
  }}
  let cache=RunTexts::new(1); assert!(std::ptr::eq(cache.get(0,&text),cache.get(0,&text)));
 }}
 println!("upstream vs pinned reference comparisons={comparisons}");
}
fn main(){
 for (label,text) in [("ascii","Dit is een praktische kopieertest van Writer. ".repeat(1400)),("unicode","één café 👩\u{200d}💻 مرحبا שלום 中日한 ".repeat(2000))] {
  let total=text.encode_utf16().count();let ranges:Vec<_>=(0..total).step_by(80).map(|start|(start,(start+80).min(total))).collect();
  let now=Instant::now();let mut a=0;
  for _ in 0..4 { for &(start,end) in &ranges { a+=black_box(reference_slice_utf16(black_box(&text),start,end)).len(); }}let old=now.elapsed();
  let now=Instant::now();let mut b=0;
  for _ in 0..4 { let cache=RunTexts::new(1);for &(start,end) in &ranges { b+=black_box(cache.get(0,black_box(&text)).whole_scalars(start,end).to_owned()).len(); }}let new=now.elapsed();
  assert_eq!(a,b);println!("{label}: utf16={total} slices={} old_ms={:.3} upstream_ms={:.3} equal_bytes={a}",ranges.len()*4,old.as_secs_f64()*1000.0,new.as_secs_f64()*1000.0);
 }
}
