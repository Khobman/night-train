//! Prints a Night Train folder as the JSON the app sees.
//! `cargo run -p train-core --example dump -- <folder> [YYYY-MM-DD]`
fn main() {
    let mut args = std::env::args().skip(1);
    let root = std::path::PathBuf::from(args.next().expect("folder"));
    let train = match args.next() {
        Some(day) => train_core::load_on(&root, chrono::NaiveDate::parse_from_str(&day, "%Y-%m-%d").expect("date")),
        None => train_core::load(&root),
    };
    println!("{}", serde_json::to_string_pretty(&train).unwrap());
}
