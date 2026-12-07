#[cfg(test)]
mod cacheproeven_direct {
    use super::*;
    use crate::{EditingDoc, EditCtx, FormatPolicy, Position, StoryRange};
    use std::collections::HashMap;
    use yrs::{Map, Text, Transact};

    fn waarde(cache: &mut WaardeCache, a: &Any, json: bool) {
        let mut normaal = DeterministicEncoderV1::new();
        if json { normaal.write_json(a); } else { normaal.write_any(a); }
        let verwacht = normaal.to_vec();
        let mut werkelijk = Vec::new();
        cache.schrijf(a, json, &mut werkelijk);
        assert_eq!(werkelijk, verwacht);
        assert!(cache.bytes() <= cache.grens);
        assert_eq!(cache.bytes(), cache.plaatsen.len() * size_of::<Option<CacheWaarde>>()
            + cache.plaatsen.iter().flatten().map(|v| v.gewicht).sum::<usize>());
    }

    fn snapshot(doc: &EditingDoc, cache: &mut WaardeCache) -> Vec<u8> {
        let verwacht = doc.encode_state_as_update_v1();
        let vector = doc.encode_state_vector_v1();
        let epoch = doc.committed_epoch();
        let werkelijk = encode_state_cached_v1(&doc.yrs_doc().transact(), cache);
        assert_eq!(werkelijk, verwacht);
        assert_eq!(doc.encode_state_as_update_v1(), verwacht);
        assert_eq!(doc.encode_state_vector_v1(), vector);
        assert_eq!(doc.committed_epoch(), epoch);
        assert!(cache.bytes() <= cache.grens);
        werkelijk
    }

    #[test]
    fn waarden_en_json_modus_blijven_exact() {
        let mut cache = WaardeCache::nieuw(1024 * 1024);
        let mut a = Any::Map(Arc::new(HashMap::from([
            ("eigen".into(), Any::Array(Arc::from([
                Any::Undefined, Any::Null, Any::Bool(true), Any::Number(-0.0),
                Any::Number(f64::NAN), Any::Number(f64::INFINITY),
                Any::BigInt(i64::MAX), Any::from("é😀\u{0}"),
                Any::Buffer(Arc::from([0u8, 255])), Any::Array(Arc::from([])),
            ]))),
        ])));
        for json in [false, true, false, true] { waarde(&mut cache, &a, json); }
        assert_eq!(cache.treffers, 2);
        let sleutel = WaardeCache::sleutel(&a, false);
        if let Any::Map(m) = &mut a {
            Arc::make_mut(m).insert("eigen".into(), Any::from("gewijzigd"));
        }
        assert_ne!(sleutel, WaardeCache::sleutel(&a, false));
        for json in [false, true, false, true] { waarde(&mut cache, &a, json); }
        assert_eq!(cache.treffers, 4);
        for a in [Any::Null, Any::Number(1.5), Any::from("losse waarde")] {
            for json in [false, true] { waarde(&mut cache, &a, json); }
        }
    }

    #[test]
    fn nul_kleine_volle_en_te_grote_waarden() {
        for grens in [0, 1, 128, 1024, 8192] {
            let mut cache = WaardeCache::nieuw(grens);
            let groot = Any::Array(Arc::from([Any::from("x".repeat(16 * 1024))]));
            let gewicht = cache.bytes();
            for json in [false, true] { waarde(&mut cache, &groot, json); }
            assert_eq!(cache.bytes(), gewicht, "Te grote waarden worden niet bewaard");
            for i in 0..300 {
                let a = Any::Array(Arc::from([Any::from(format!("waarde-{i}")), Any::Number(i as f64)]));
                for json in [false, true, false, true] { waarde(&mut cache, &a, json); }
            }
        }
    }

    #[test]
    fn begrensde_collisies_vallen_terug() {
        let mut cache = WaardeCache::nieuw(size_of::<Option<CacheWaarde>>() * 8 * 32);
        assert_eq!(cache.plaatsen.len(), 32);
        let mut groepen: Vec<Vec<Any>> = (0..32).map(|_| Vec::new()).collect();
        let mut gekozen = None;
        // Alleen de stimulus gebruikt de indexformule. De orakelbytes komen
        // steeds uit de oorspronkelijke encoder, ook bij de 17e botsing.
        for i in 0..10000 {
            let a = Any::Array(Arc::from([Any::Number(i as f64)]));
            let s = WaardeCache::sleutel(&a, false).unwrap();
            let plek = (s.1.rotate_right(4) ^ s.2.wrapping_mul(31)
                ^ usize::from(s.0).wrapping_mul(997)) % cache.plaatsen.len();
            groepen[plek].push(a);
            if groepen[plek].len() == 17 { gekozen = Some(plek); break; }
        }
        let botsers = &groepen[gekozen.expect("Geen geldige collisiestimulus")];
        for a in &botsers[..16] { waarde(&mut cache, a, false); }
        assert_eq!(cache.plaatsen.iter().flatten().count(), 16);
        assert!(cache.plaatsen.iter().any(Option::is_none));
        let gewicht = cache.bytes();
        let treffers = cache.treffers;
        let missers = cache.missers;
        for _ in 0..2 { waarde(&mut cache, &botsers[16], false); }
        assert_eq!(cache.bytes(), gewicht);
        assert_eq!(cache.treffers, treffers);
        assert_eq!(cache.missers, missers + 2);
        for a in &botsers[..16] { waarde(&mut cache, a, false); }
        assert_eq!(cache.treffers, treffers + 16);
    }

    #[test]
    fn sterke_eigenaar_wordt_vrijgegeven() {
        let mut cache = WaardeCache::nieuw(64 * 1024);
        let a = Any::Map(Arc::new(HashMap::from([("eigen".into(), Any::from("inhoud"))])));
        let zwak = if let Any::Map(m) = &a { Arc::downgrade(m) } else { unreachable!() };
        waarde(&mut cache, &a, false);
        waarde(&mut cache, &a, true);
        assert_eq!(cache.plaatsen.iter().flatten().count(), 2);
        drop(a);
        assert!(zwak.upgrade().is_some(), "Cache houdt de oorspronkelijke identiteit vast");
        drop(cache);
        assert!(zwak.upgrade().is_none(), "Vrijgeven cache laat de eigenaar los");
    }

    #[test]
    fn twee_replicas_mutaties_en_externe_updates() {
        let a = EditingDoc::new(77); a.keep_deleted();
        let basis = a.encode_state_as_update_v1();
        let b = EditingDoc::new(78); b.keep_deleted(); b.apply_update_v1(&basis).unwrap();
        let mut ca = WaardeCache::nieuw(1024 * 1024);
        let mut cb = WaardeCache::nieuw(1024 * 1024);
        let tekst = a.yrs_doc().get_or_insert_text("eigen proeftekst");
        let kaart = a.yrs_doc().get_or_insert_map("eigen proefwaarden");
        for i in 0..20 {
            tekst.insert(&mut a.yrs_doc().transact_mut(), 0, "nieuwe woorden ");
            if i % 2 == 0 { tekst.remove_range(&mut a.yrs_doc().transact_mut(), 0, 2); }
            kaart.insert(&mut a.yrs_doc().transact_mut(), "genest",
                Any::Array(Arc::from([Any::from(format!("waarde-{i}")), Any::Null])));
            let vector = a.encode_state_vector_v1();
            for _ in 0..2 { snapshot(&a, &mut ca); }
            assert_eq!(a.encode_state_vector_v1(), vector);
            assert_eq!(snapshot(&b, &mut cb), basis);
        }
        assert!(ca.treffers > 0, "De echte snapshotroute moet cachetreffers hebben");
        let peer = yrs::Doc::new();
        peer.transact_mut().apply_update(Update::decode_v1(&snapshot(&a, &mut ca)).unwrap()).unwrap();
        peer.get_or_insert_text("eigen proeftekst").insert(&mut peer.transact_mut(), 0, "extern ");
        let extern_bytes = peer.transact().encode_state_as_update_v1(&StateVector::default());
        a.apply_update_v1(&extern_bytes).unwrap();
        let actueel = snapshot(&a, &mut ca);
        assert_eq!(snapshot(&b, &mut cb), basis);
        let mut koud = WaardeCache::nieuw(1024 * 1024);
        assert_eq!(koud.treffers, 0);
        assert_eq!(snapshot(&a, &mut koud), actueel);
    }

    fn pending(verwijderen: bool) {
        let peer = EditingDoc::new(902);
        peer.create_story("body", "abc", "Normal", "left").unwrap();
        let bekend = peer.encode_state_vector_v1();
        if verwijderen {
            peer.delete_range(&EditCtx::local("", ""), StoryRange::new("body", 0, 2)).unwrap();
        } else {
            peer.insert_text(&EditCtx::local("", ""), Position::new("body", 1), "x", FormatPolicy::Plain).unwrap();
        }
        let doc = EditingDoc::new(903);
        doc.apply_update_v1(&peer.encode_diff_v1(&bekend).unwrap()).unwrap();
        {
            let txn = doc.yrs_doc().transact();
            if verwijderen { assert!(txn.store().pending_ds().is_some()); }
            else { assert!(txn.store().pending_update().is_some()); }
        }
        let mut cache = WaardeCache::nieuw(1024 * 1024);
        let waarde_bron = Any::Map(Arc::new(HashMap::from([("eigen".into(), Any::from("warm"))])));
        waarde(&mut cache, &waarde_bron, false);
        waarde(&mut cache, &waarde_bron, false);
        assert!(cache.treffers > 0);
        let cijfers = (cache.bytes(), cache.treffers, cache.missers);
        for _ in 0..2 { snapshot(&doc, &mut cache); }
        assert_eq!((cache.bytes(), cache.treffers, cache.missers), cijfers,
            "Pending gaat geheel via de oorspronkelijke encoder");
        doc.apply_update_v1(&peer.encode_state_as_update_v1()).unwrap();
        {
            let txn = doc.yrs_doc().transact();
            assert!(txn.store().pending_update().is_none());
            assert!(txn.store().pending_ds().is_none());
        }
        assert_eq!(snapshot(&doc, &mut cache), peer.encode_state_as_update_v1());
        assert_eq!(doc.encode_state_vector_v1(), peer.encode_state_vector_v1());
    }

    #[test]
    fn pending_updates_behouden_bytes_en_vector() { pending(false); }

    #[test]
    fn pending_deletions_behouden_bytes_en_vector() { pending(true); }
}
