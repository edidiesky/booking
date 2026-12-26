import { favoriteRepository } from "./favorite.repository";
export class FavoriteService {
  /**
   * @description Add favorite
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  add(...args: Parameters<typeof favoriteRepository.add>) {
    return favoriteRepository.add(...args);
  }

  /**
   * @description Remove favorite
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  remove(...args: Parameters<typeof favoriteRepository.remove>) {
    return favoriteRepository.remove(...args);
  }

  /**
   * @description List by guest
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  listByGuest(...args: Parameters<typeof favoriteRepository.listByGuest>) {
    return favoriteRepository.listByGuest(...args);
  }

  /**
   * @description Favorited ids among
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  favoritedIdsAmong(...args: Parameters<typeof favoriteRepository.favoritedIdsAmong>) {
    return favoriteRepository.favoritedIdsAmong(...args);
  }
}

export const favoriteService = new FavoriteService();
