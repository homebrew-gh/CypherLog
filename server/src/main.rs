#[tokio::main]
async fn main() {
    std::process::exit(homebrew_server::cli::main(cypherlog::app, vec![]).await);
}
